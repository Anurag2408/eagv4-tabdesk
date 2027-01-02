import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  TABDESK_PLAN_SCHEMA,
  estimateCostUsd,
  validateTabdeskPlan,
  type CompactTabInput,
  type TabdeskModelId,
} from './src/data/tabdeskAi.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractSources(steps: unknown): Array<{ title: string; url: string }> {
  const seen = new Set<string>();
  const sources: Array<{ title: string; url: string }> = [];
  if (!Array.isArray(steps)) return sources;
  for (const step of steps) {
    if (step && typeof step === 'object' && (step as { type?: string }).type === 'model_output') {
      const content = (step as { content?: unknown[] }).content ?? [];
      for (const block of content) {
        if (block && typeof block === 'object' && (block as { type?: string }).type === 'text') {
          const annotations = (block as { annotations?: unknown[] }).annotations ?? [];
          for (const ann of annotations) {
            if (
              ann &&
              typeof ann === 'object' &&
              (ann as { type?: string }).type === 'url_citation'
            ) {
              const url = (ann as { url?: string }).url;
              const title = (ann as { title?: string }).title || url || 'Source';
              if (url && !seen.has(url)) {
                seen.add(url);
                sources.push({ title, url });
              }
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 8);
}

function parseJsonFromOutput(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const startObj = candidate.indexOf('{');
    const startArr = candidate.indexOf('[');
    if (startArr !== -1 && (startObj === -1 || startArr < startObj)) {
      const endArr = candidate.lastIndexOf(']');
      if (endArr > startArr) {
        return JSON.parse(candidate.slice(startArr, endArr + 1));
      }
    }
    if (startObj !== -1) {
      const endObj = candidate.lastIndexOf('}');
      if (endObj > startObj) {
        return JSON.parse(candidate.slice(startObj, endObj + 1));
      }
    }
    throw new Error('Could not parse structured JSON returned by Gemini.');
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Allow unpacked TabDesk Chrome extension to stream from this proxy
  const setTabdeskCors = (req: Request, res: Response) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (origin.startsWith('chrome-extension://') ||
        origin.startsWith('http://localhost') ||
        origin.startsWith('http://127.0.0.1') ||
        origin.endsWith('.run.app'))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else if (!origin) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  };

  app.options('/api/tabdesk/ai-plan', (req: Request, res: Response) => {
    setTabdeskCors(req, res);
    res.status(204).end();
  });

  // Streaming JSON-schema TabDesk AI planner with strict validation + 1 automatic error-guided retry
  app.post('/api/tabdesk/ai-plan', async (req: Request, res: Response) => {
    setTabdeskCors(req, res);

    const allowedModels = new Set<TabdeskModelId>(['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
    const rawModel =
      typeof req.body?.model === 'string' ? req.body.model : 'gemini-3.5-flash-lite';
    const model: TabdeskModelId = allowedModels.has(rawModel as TabdeskModelId)
      ? (rawModel as TabdeskModelId)
      : 'gemini-3.5-flash-lite';

    const rawTabs = Array.isArray(req.body?.tabs) ? req.body.tabs : [];
    const tabs: CompactTabInput[] = rawTabs.slice(0, 40).map((item: unknown, i: number) => {
      const o = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        id: typeof o.id === 'string' && o.id.trim() ? o.id.trim() : `tab-${i + 1}`,
        title: typeof o.title === 'string' ? o.title.slice(0, 160) : 'Untitled Tab',
        url: typeof o.url === 'string' ? o.url.slice(0, 300) : 'https://example.com',
        domain: typeof o.domain === 'string' ? o.domain.slice(0, 80) : 'web',
        lastActiveHoursAgo:
          typeof o.lastActiveHoursAgo === 'number' && Number.isFinite(o.lastActiveHoursAgo)
            ? Number(o.lastActiveHoursAgo.toFixed(1))
            : 1,
        estMemoryMb:
          typeof o.estMemoryMb === 'number' && Number.isFinite(o.estMemoryMb)
            ? Math.round(o.estMemoryMb)
            : 120,
        suspended: Boolean(o.suspended),
      };
    });

    if (tabs.length === 0) {
      res.status(400).json({ error: 'At least one open tab is required.' });
      return;
    }

    const goal =
      typeof req.body?.goal === 'string' && req.body.goal.trim()
        ? req.body.goal.trim().slice(0, 300)
        : 'Group open tabs cleanly by project, flag duplicate URLs to close, flag 24h+ stale tabs to suspend, and recommend only high-value articles for Read Tomorrow.';
    const simulateFailureOnce = Boolean(req.body?.simulateFailureOnce);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const allowedTabIds = new Set(tabs.map((t) => t.id));
    const systemInstruction = [
      'You are TabDesk AI, a precise Chrome tab and workspace organizer.',
      'Return ONLY compact valid JSON conforming strictly to the provided schema—no markdown fences or prose.',
      'Use ONLY exact tab IDs from the provided list; never invent or rename IDs.',
      'Group every tab into a concise 2-3 word project name with one of these colors: blue, slate, green, amber, purple, cyan.',
      'Keep summary to 1 short sentence and each group reason under 6 words.',
      'Select only genuinely useful long-form reads for readTomorrowIds.',
    ].join(' ');

    const basePrompt = [
      `Goal: ${goal}`,
      `Open tabs (${tabs.length}):`,
      JSON.stringify(tabs),
    ].join('\n');

    const startedAt = Date.now();
    let firstTokenMs: number | null = null;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let usageWasEstimated = false;
    let firstTryValid = false;
    let finalValid = false;
    let lastRawOutput = '';
    let lastErrors: string[] = [];
    let finalPlan = null;
    let attempts = 0;

    try {
      const ai = getGeminiClient();

      for (let attempt = 1; attempt <= 2; attempt += 1) {
        attempts = attempt;
        sendEvent({ type: 'attempt_start', attempt, model });

        let attemptText = '';
        let promptForAttempt = basePrompt;
        if (attempt === 2) {
          promptForAttempt = [
            basePrompt,
            '',
            'PREVIOUS ATTEMPT FAILED VALIDATION.',
            `Error(s): ${lastErrors.join(' | ')}`,
            `Previous invalid output: ${lastRawOutput.slice(0, 1200)}`,
            'Fix every error and return compact single-line valid JSON matching the schema exactly. Keep reasons under 5 words. No trailing commas.',
          ].join('\n');
        }

        let streamCompleted = true;

        if (attempt === 1 && simulateFailureOnce) {
          // Deliberate malformed JSON payload to let users test the real validator + automatic retry path
          const malformedChunks = [
            '{"summary": "Ok", ',
            '"groups": [{"name": "Broken", "color": "neon-pink", "tabIds": []}], ',
            '"readTomorrowIds": "not-an-array"}',
          ];
          for (const chunk of malformedChunks) {
            if (firstTokenMs === null) firstTokenMs = Date.now() - startedAt;
            attemptText += chunk;
            sendEvent({ type: 'delta', attempt, text: chunk });
            await new Promise((r) => setTimeout(r, 90));
          }
          totalInputTokens += Math.ceil(promptForAttempt.length / 4);
          totalOutputTokens += Math.ceil(attemptText.length / 4);
          usageWasEstimated = true;
        } else {
          streamCompleted = false;
          const stream = await ai.interactions.create({
            model,
            input: promptForAttempt,
            system_instruction: systemInstruction,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: TABDESK_PLAN_SCHEMA as unknown as Record<string, unknown>,
            },
            generation_config: {
              thinking_level: model === 'gemini-4-hydrogen' ? 'low' : 'minimal',
            },
            stream: true,
            store: false,
          });

          let gotUsage = false;
          for await (const event of stream) {
            const ev = event as {
              event_type?: string;
              delta?: { type?: string; text?: string };
              interaction?: {
                status?: string;
                output_text?: string;
                usage?: {
                  total_input_tokens?: number;
                  total_output_tokens?: number;
                  input_tokens?: number;
                  output_tokens?: number;
                };
              };
            };

            if (ev.event_type === 'step.delta' && ev.delta?.type === 'text' && ev.delta.text) {
              if (firstTokenMs === null) firstTokenMs = Date.now() - startedAt;
              attemptText += ev.delta.text;
              sendEvent({ type: 'delta', attempt, text: ev.delta.text });
            }

            if (ev.event_type === 'interaction.completed') {
              streamCompleted = true;
              if (
                !attemptText.trim() &&
                typeof ev.interaction?.output_text === 'string' &&
                ev.interaction.output_text.trim()
              ) {
                attemptText = ev.interaction.output_text;
                sendEvent({ type: 'delta', attempt, text: attemptText });
              }
              if (ev.interaction?.usage) {
                const u = ev.interaction.usage;
                const inTok = u.total_input_tokens ?? u.input_tokens;
                const outTok = u.total_output_tokens ?? u.output_tokens;
                if (typeof inTok === 'number' && Number.isFinite(inTok)) {
                  totalInputTokens += inTok;
                  gotUsage = true;
                }
                if (typeof outTok === 'number' && Number.isFinite(outTok)) {
                  totalOutputTokens += outTok;
                  gotUsage = true;
                }
              }
            }
          }

          if (!gotUsage) {
            totalInputTokens += Math.ceil((systemInstruction.length + promptForAttempt.length) / 4);
            totalOutputTokens += Math.ceil(attemptText.length / 4);
            usageWasEstimated = true;
          }
        }

        lastRawOutput = attemptText;

        let parsed: unknown;
        try {
          parsed = parseJsonFromOutput(attemptText);
        } catch (parseErr) {
          const msg = parseErr instanceof Error ? parseErr.message : 'Invalid JSON syntax.';
          lastErrors = [
            !streamCompleted
              ? `Stream ended early before completion (${msg})`
              : `JSON parse error: ${msg}`,
          ];
          sendEvent({
            type: 'validation_error',
            attempt,
            errors: lastErrors,
            willRetry: attempt === 1,
          });
          if (attempt === 1) continue;
          break;
        }

        const validation = validateTabdeskPlan(parsed, allowedTabIds);
        if (validation.valid && validation.plan) {
          if (attempt === 1) firstTryValid = true;
          finalValid = true;
          finalPlan = validation.plan;
          lastErrors = [];
          break;
        }

        lastErrors = validation.errors;
        sendEvent({
          type: 'validation_error',
          attempt,
          errors: lastErrors,
          willRetry: attempt === 1,
        });
      }

      const latencyMs = Date.now() - startedAt;
      const estCostUsd = estimateCostUsd(model, totalInputTokens, totalOutputTokens);

      sendEvent({
        type: 'complete',
        model,
        success: finalValid && Boolean(finalPlan),
        firstTryValid,
        finalValid,
        attempts,
        latencyMs,
        ttftMs: firstTokenMs,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        usageWasEstimated,
        estCostUsd,
        validationErrors: lastErrors,
        rawText: lastRawOutput,
        plan: finalPlan,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Streaming AI request failed.';
      console.error('TabDesk AI stream error:', err);
      sendEvent({ type: 'error', message });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  // Live grounded refresh of Top 10 recent geospatial FL / Meta-Learning / LLM papers
  app.post('/api/research/refresh', async (req: Request, res: Response) => {
    const focus = typeof req.body?.focus === 'string' ? req.body.focus.trim().slice(0, 200) : '';
    try {
      const ai = getGeminiClient();
      const prompt = [
        'Use Google Search to find the 10 most recent and impactful real research papers (primarily 2024–2026 on arXiv or major venues) across:',
        '1) Federated Learning for digital maps, live traffic/ETA forecasting, road networks, crowdsourced map updates, or satellite base maps (3 papers)',
        '2) Meta-Learning / few-shot learning / vectorized HD map construction, road/building extraction, or real-time map change detection (3 papers)',
        '3) Large Language Models (LLMs/MLLMs) for OpenStreetMap enrichment, lane knowledge, turn-by-turn landmark routing, navigation reasoning, POI/geocoding, or crowdsourced map verification (4 papers)',
        focus ? `Prioritize papers related to this extra reader interest: ${focus}.` : '',
        'Focus broadly on real-world digital mapping (like Google Maps, TomTom, and OpenStreetMap—not only floods/disasters) and everyday human benefit: fresher road maps, clearer navigation, lower congestion, privacy-preserving traffic sharing, equitable global map coverage, and safer roads.',
        'Every paper MUST have a real verifiable arXiv or official paper URL found via search.',
        'Return ONLY a JSON array (no extra prose outside JSON) of exactly 10 objects with these exact keys:',
        'id, rank (1-10), title, shortTitle, authors, institution, publishedDate (e.g. "Oct 2026"), publishedSort (e.g. "2026-10-15"), arxivId (e.g. "arXiv:2610.36582" or venue short tag), url, pdfUrl, pillar (must be one of "Federated Learning", "Meta-Learning", "LLMs & Maps"), impactDomain (must be one of "Map Building", "Routing & Traffic", "Privacy & Equity", "Climate & Safety"), readingTimeMin (integer 8-25), complexity (must be one of "Accessible", "Applied", "Deep Technical"), oneLineImpact, executiveSummary (2-3 crisp sentences), humanBenefit, methodSummary, keyResult, readIf, skipIf, limitation, datasetsOrBenchmarks.',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a rigorous geospatial AI research librarian covering digital map construction, navigation, traffic, OpenStreetMap, HD maps, and earth observation. Only include real papers verified in Google Search results. Never fabricate arXiv IDs or URLs. Output valid JSON array inside a markdown json code block.',
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const rawText = interaction.output_text ?? '';
      if (!rawText.trim()) {
        res.status(502).json({ error: 'No response text returned from research search.' });
        return;
      }

      const parsed = parseJsonFromOutput(rawText);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        res.status(502).json({ error: 'Live search did not return a paper list.' });
        return;
      }

      const validPillars = new Set(['Federated Learning', 'Meta-Learning', 'LLMs & Maps']);
      const validDomains = new Set([
        'Map Building',
        'Routing & Traffic',
        'Privacy & Equity',
        'Climate & Safety',
      ]);
      const validComplexities = new Set(['Accessible', 'Applied', 'Deep Technical']);

      const papers = parsed.slice(0, 10).map((item, idx) => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const safeUrl = typeof obj.url === 'string' && /^https?:\/\//i.test(obj.url) ? obj.url : 'https://arxiv.org';
        const safePdf =
          typeof obj.pdfUrl === 'string' && /^https?:\/\//i.test(obj.pdfUrl) ? obj.pdfUrl : safeUrl;
        const pillar = typeof obj.pillar === 'string' && validPillars.has(obj.pillar)
          ? obj.pillar
          : idx < 3
            ? 'Federated Learning'
            : idx < 6
              ? 'Meta-Learning'
              : 'LLMs & Maps';
        const impactDomain =
          typeof obj.impactDomain === 'string' && validDomains.has(obj.impactDomain)
            ? obj.impactDomain
            : 'Map Building';
        const complexity =
          typeof obj.complexity === 'string' && validComplexities.has(obj.complexity)
            ? obj.complexity
            : 'Applied';

        return {
          id: typeof obj.id === 'string' && obj.id ? obj.id : `paper-${Date.now()}-${idx + 1}`,
          rank: idx + 1,
          title: typeof obj.title === 'string' ? obj.title : `Untitled Research Paper ${idx + 1}`,
          shortTitle:
            typeof obj.shortTitle === 'string'
              ? obj.shortTitle
              : typeof obj.title === 'string'
                ? obj.title.slice(0, 38)
                : `Paper ${idx + 1}`,
          authors: typeof obj.authors === 'string' ? obj.authors : 'Authors unavailable',
          institution: typeof obj.institution === 'string' ? obj.institution : 'Research Group',
          publishedDate: typeof obj.publishedDate === 'string' ? obj.publishedDate : '2026',
          publishedSort:
            typeof obj.publishedSort === 'string' ? obj.publishedSort : '2026-01-01',
          arxivId: typeof obj.arxivId === 'string' ? obj.arxivId : 'Preprint',
          url: safeUrl,
          pdfUrl: safePdf,
          pillar,
          impactDomain,
          readingTimeMin:
            typeof obj.readingTimeMin === 'number' && Number.isFinite(obj.readingTimeMin)
              ? Math.max(6, Math.min(45, Math.round(obj.readingTimeMin)))
              : 14,
          complexity,
          oneLineImpact: typeof obj.oneLineImpact === 'string' ? obj.oneLineImpact : '',
          executiveSummary: typeof obj.executiveSummary === 'string' ? obj.executiveSummary : '',
          humanBenefit: typeof obj.humanBenefit === 'string' ? obj.humanBenefit : '',
          methodSummary: typeof obj.methodSummary === 'string' ? obj.methodSummary : '',
          keyResult: typeof obj.keyResult === 'string' ? obj.keyResult : '',
          readIf: typeof obj.readIf === 'string' ? obj.readIf : '',
          skipIf: typeof obj.skipIf === 'string' ? obj.skipIf : '',
          limitation: typeof obj.limitation === 'string' ? obj.limitation : '',
          datasetsOrBenchmarks:
            typeof obj.datasetsOrBenchmarks === 'string' ? obj.datasetsOrBenchmarks : '',
        };
      });

      res.json({
        papers,
        sources: extractSources(interaction.steps),
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to refresh research papers.';
      console.error('Research refresh error:', error);
      res.status(500).json({ error: message });
    }
  });

  // Grounded deep reading-decision brief for a single paper
  app.post('/api/research/deep-brief', async (req: Request, res: Response) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const arxivId = typeof req.body?.arxivId === 'string' ? req.body.arxivId.trim() : '';
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const role = typeof req.body?.role === 'string' ? req.body.role.trim().slice(0, 120) : 'ML engineer & geospatial researcher';

    if (!title) {
      res.status(400).json({ error: 'Paper title is required.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const prompt = [
        `Evaluate this research paper for a ${role} deciding whether to invest time reading the full PDF:`,
        `Title: ${title}`,
        arxivId ? `Identifier: ${arxivId}` : '',
        url ? `URL: ${url}` : '',
        'Use Google Search to check for code repositories, benchmark critiques, follow-up papers, or real-world details about this exact paper.',
        'Return ONLY a JSON object inside a ```json block with these exact keys:',
        '{ "verdict": "one crisp sentence recommendation (Read full paper / Skim abstract & method / Bookmark for reference) with concrete reason", "prerequisites": "concise background concepts needed", "reproducibility": "what search reveals about code, datasets, or open weights (be honest if unverified)", "practicalUseCase": "one realistic humanitarian or mapping workflow where this paper applies immediately", "criticalQuestions": ["3 sharp questions a reader should verify while reading"] }',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a candid technical research advisor helping readers decide what to read deeply vs. skim. Stay grounded strictly in Google Search results and avoid hype.',
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const rawText = interaction.output_text ?? '';
      const parsed = parseJsonFromOutput(rawText) as Record<string, unknown>;

      res.json({
        verdict: typeof parsed.verdict === 'string' ? parsed.verdict : 'Skim the abstract and methodology first.',
        prerequisites:
          typeof parsed.prerequisites === 'string'
            ? parsed.prerequisites
            : 'Standard deep learning and remote-sensing evaluation basics.',
        reproducibility:
          typeof parsed.reproducibility === 'string'
            ? parsed.reproducibility
            : 'Check the linked arXiv page for linked repositories or dataset scripts.',
        practicalUseCase:
          typeof parsed.practicalUseCase === 'string'
            ? parsed.practicalUseCase
            : 'Pilot geospatial mapping workflows with limited labeled regional data.',
        criticalQuestions: Array.isArray(parsed.criticalQuestions)
          ? parsed.criticalQuestions.filter((q): q is string => typeof q === 'string').slice(0, 4)
          : [],
        sources: extractSources(interaction.steps),
        generatedAt: new Date().toISOString(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate reading brief.';
      console.error('Deep brief error:', error);
      res.status(500).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const srcAssets = path.resolve(__dirname, 'src/assets');
    if (fs.existsSync(srcAssets)) {
      app.use('/src/assets', express.static(srcAssets));
    }
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`GeoDigest server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});

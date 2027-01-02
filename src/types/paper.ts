export type ResearchPillar = 'Federated Learning' | 'Meta-Learning' | 'LLMs & Maps';

export type ImpactDomain =
  | 'Map Building'
  | 'Routing & Traffic'
  | 'Privacy & Equity'
  | 'Climate & Safety';

export type TriageStatus = 'unread' | 'saved' | 'read' | 'skipped';

export interface ResearchPaper {
  id: string;
  rank: number;
  title: string;
  shortTitle: string;
  authors: string;
  institution: string;
  publishedDate: string; // Month YYYY display
  publishedSort: string; // YYYY-MM-DD for sorting
  arxivId: string;
  url: string;
  pdfUrl: string;
  pillar: ResearchPillar;
  impactDomain: ImpactDomain;
  readingTimeMin: number;
  complexity: 'Accessible' | 'Applied' | 'Deep Technical';
  oneLineImpact: string;
  executiveSummary: string;
  humanBenefit: string;
  methodSummary: string;
  keyResult: string;
  readIf: string;
  skipIf: string;
  limitation: string;
  datasetsOrBenchmarks: string;
}

export interface GroundedSource {
  title: string;
  url: string;
}

export interface DeepBrief {
  verdict: string;
  prerequisites: string;
  reproducibility: string;
  practicalUseCase: string;
  criticalQuestions: string[];
  sources: GroundedSource[];
  generatedAt: string;
}

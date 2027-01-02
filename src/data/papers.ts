import { ResearchPaper } from '../types/paper';

export const INITIAL_PAPERS: ResearchPaper[] = [
  {
    id: 'structured-maps-svg-2026',
    rank: 1,
    title: 'Structured Maps for Landmark-Based Route Instructions with LLMs',
    shortTitle: 'Structured Maps (SVG Routing)',
    authors: 'M. Matsumoto et al.',
    institution: 'OpenStreetMap Navigation Research',
    publishedDate: 'Oct 2026',
    publishedSort: '2026-10-20',
    arxivId: 'arXiv:2610.36582',
    url: 'https://arxiv.org/abs/2610.36582',
    pdfUrl: 'https://arxiv.org/pdf/2610.36582',
    pillar: 'LLMs & Maps',
    impactDomain: 'Routing & Traffic',
    readingTimeMin: 13,
    complexity: 'Applied',
    oneLineImpact: 'Feeds OpenStreetMap geometry as structured SVG so LLMs give human-friendly landmark directions instead of raw meters.',
    executiveSummary:
      'Turn-by-turn apps like Google Maps and TomTom increasingly want natural directions ("turn right at the bakery") instead of rigid street distances. This paper encodes map geometry and labels in SVG format—keeping a direct geometric link to rendered map tiles—and shows that structured text lets LLMs pick clearer landmarks at turns and destinations.',
    humanBenefit:
      'Makes everyday walking and driving navigation clearer, less distracting, and easier to follow in unfamiliar neighborhoods.',
    methodSummary:
      'Encodes OpenStreetMap spatial features as structured SVG paired with a new dataset of human-written route instructions; evaluates landmark selection across five LLMs and fine-tuned smaller local models.',
    keyResult:
      'Structured SVG text matches or beats raster PNG map inputs for landmark reasoning while enabling compact fine-tuned local LLMs to run efficiently.',
    readIf:
      'You build navigation prompts, turn-by-turn voice directions, or LLM tools on top of OpenStreetMap/GeoJSON tiles.',
    skipIf:
      'You only work on raw pixel-level satellite segmentation rather than vector road maps and instructions.',
    limitation:
      'Quality still depends on how richly shops, corners, and visual landmarks are tagged inside the underlying OpenStreetMap layer.',
    datasetsOrBenchmarks: 'Human route-description + OpenStreetMap SVG dataset',
  },
  {
    id: 'map-reason-osm-2026',
    rank: 2,
    title: 'MapReason-OSM: Can Vision-Language Models Make Graph-Verifiable Mobility Decisions from Street Maps?',
    shortTitle: 'MapReason-OSM',
    authors: 'Srinivas Venkatanarayanan, Clement Pakkam Isaac',
    institution: 'Mobility AI Benchmark',
    publishedDate: 'Jun 2026',
    publishedSort: '2026-06-18',
    arxivId: 'arXiv:2606.22597',
    url: 'https://arxiv.org/abs/2606.22597',
    pdfUrl: 'https://arxiv.org/pdf/2606.22597',
    pillar: 'LLMs & Maps',
    impactDomain: 'Routing & Traffic',
    readingTimeMin: 15,
    complexity: 'Applied',
    oneLineImpact: 'Tests whether VLMs reading street maps actually choose legal, optimal routes and facility locations against exact road graphs.',
    executiveSummary:
      'Visual map benchmarks often reward plausible-sounding prose even when a suggested turn goes the wrong way down a one-way street. MapReason-OSM pairs self-rendered OpenStreetMap vector panels across ten U.S. downtowns with hidden street graphs and exact mathematical oracles to score legality, optimality, and scale consistency.',
    humanBenefit:
      'Raises the safety and reliability bar before AI map assistants guide commuters, deliveries, or civic planners using visual map screenshots.',
    methodSummary:
      '6,000-instance evaluation harness snapping structured VLM outputs (routing, facility placement, visual disambiguation) directly onto ground-truth OSM street graphs for exact cost verification.',
    keyResult:
      'Shows that modern VLMs handle simple route-reading reasonably well, yet struggle sharply with multi-constraint facility placement and zoom-scale consistency.',
    readIf:
      'You evaluate multimodal AI agents on real street maps or want an exact graph oracle instead of fuzzy LLM-as-judge scoring.',
    skipIf:
      'You strictly need a new map-drawing architecture rather than a rigorous benchmark for map reasoning.',
    limitation:
      'Covers 10 U.S. downtown grids; informal street layouts and non-English signage remain untested.',
    datasetsOrBenchmarks: '6,000 OSM downtown graph-oracle instances',
  },
  {
    id: 'fed-orbit-2026',
    rank: 3,
    title: 'FedOrbit: Adaptive Personalized Federated Learning for Non-IID LEO Satellite Constellations',
    shortTitle: 'FedOrbit (Satellite Base Maps)',
    authors: 'Satwat Bashir, Tasos Dagiuklas, Muddesar Iqbal',
    institution: 'London South Bank University',
    publishedDate: 'Aug 2026',
    publishedSort: '2026-08-15',
    arxivId: 'arXiv:2608.09687',
    url: 'https://arxiv.org/abs/2608.09687',
    pdfUrl: 'https://arxiv.org/pdf/2608.09687',
    pillar: 'Federated Learning',
    impactDomain: 'Climate & Safety',
    readingTimeMin: 16,
    complexity: 'Deep Technical',
    oneLineImpact: 'Lets imaging satellites collaboratively keep global base maps fresh across orbits without downlinking raw tiles.',
    executiveSummary:
      'Satellite imagery feeds the base layer of modern global maps, yet satellites flying over oceans, deserts, and dense cities see radically skewed (non-IID) data and limited ground links. FedOrbit trains models across inter-satellite links and adapts personalization to class overlap, cutting downlink traffic while lifting mapping accuracy.',
    humanBenefit:
      'Keeps satellite base maps fresher and more accurate worldwide for land-use tracking, road change alerts, and environmental monitoring.',
    methodSummary:
      'Continuous orbit-level training over inter-satellite links, class-aware hierarchical aggregation, quality-weighted feature updates, and adaptive feature decomposition.',
    keyResult:
      'Highest accuracy in 5 of 6 remote-sensing benchmarks; up to +16.1 pp (Dirichlet) and +8.6 pp (pathological non-IID) over strongest FL baselines with minimal orbit disparity.',
    readIf:
      'You build distributed Earth-observation base-map pipelines or federated learning across highly skewed geographic regions.',
    skipIf:
      'All your map training tiles are already centralized in a single cloud bucket with unlimited bandwidth.',
    limitation:
      'Validated on simulated orbital partitions; real cloud occlusion and radiation faults require additional field hardening.',
    datasetsOrBenchmarks: '3 remote-sensing benchmarks (Dirichlet & pathological skew)',
  },
  {
    id: 'auto-fed-traffic-2025',
    rank: 4,
    title: 'AutoFed: Personalized Federated Traffic Prediction via Adaptive Prompt',
    shortTitle: 'AutoFed (Federated Traffic)',
    authors: 'Zijian Zhao et al.',
    institution: 'Intelligent Transportation Systems Research',
    publishedDate: 'Dec 2025',
    publishedSort: '2025-12-28',
    arxivId: 'arXiv:2512.24625',
    url: 'https://arxiv.org/abs/2512.24625',
    pdfUrl: 'https://arxiv.org/pdf/2512.24625',
    pillar: 'Federated Learning',
    impactDomain: 'Privacy & Equity',
    readingTimeMin: 15,
    complexity: 'Deep Technical',
    oneLineImpact: 'Shares traffic & ETA intelligence across cities with different road network sizes using tiny prompts—no raw travel logs pooled.',
    executiveSummary:
      'Live traffic and ETA layers power apps like Google Maps and TomTom, yet cities and fleet operators often cannot pool raw travel demand logs for privacy reasons. AutoFed replaces manual graph tuning and full weight sharing with a compact, globally shared prompt matrix that works even when clients have completely different road-graph sizes.',
    humanBenefit:
      'Delivers more accurate congestion forecasts and cleaner commutes for cities and ride-hailing fleets while keeping individual movement logs private.',
    methodSummary:
      'Client-aligned adapter distills local traffic flow into a shared prompt matrix that conditions each client’s personalized predictor, decoupling communication cost from road-graph size.',
    keyResult:
      'Stronger traffic flow and demand prediction accuracy with significantly lower per-round communication cost across real-world multi-city datasets without manual hyperparameter search.',
    readIf:
      'You work on live traffic/ETA layers, cross-city mobility sharing, or personalized federated graph forecasting.',
    skipIf:
      'You focus solely on static vector road geometry without temporal traffic or demand signals.',
    limitation:
      'Evaluated on regional travel demand and loop-sensor datasets; sudden road closures still require real-time incident feeds.',
    datasetsOrBenchmarks: 'Real-world travel demand & traffic flow datasets',
  },
  {
    id: 'rtmap-crowdsourced-hd-2025',
    rank: 5,
    title: 'RTMap: Real-Time Recursive Mapping with Change Detection and Localization',
    shortTitle: 'RTMap (Live Map Updates)',
    authors: 'Yuheng Du et al.',
    institution: 'Crowdsourced HD Mapping Group',
    publishedDate: 'Jul 2025',
    publishedSort: '2025-07-02',
    arxivId: 'arXiv:2507.00980',
    url: 'https://arxiv.org/abs/2507.00980',
    pdfUrl: 'https://arxiv.org/pdf/2507.00980',
    pillar: 'Meta-Learning',
    impactDomain: 'Map Building',
    readingTimeMin: 16,
    complexity: 'Deep Technical',
    oneLineImpact: 'Turns everyday vehicle passes into a self-updating HD map that detects new lane lines and construction changes in real time.',
    executiveSummary:
      'Static map builds decay the moment a city repaints lanes or opens a detour. RTMap treats crowdsourced multi-traversal HD maps as a self-evolving memory, modeling positional uncertainty across vehicles while simultaneously localizing cars and flagging changed road elements asynchronously.',
    humanBenefit:
      'Keeps lane-level navigation maps continuously fresh and safer for everyday drivers, fleets, and driver-assistance systems without expensive survey vans.',
    methodSummary:
      'Recursive multi-traversal map fusion combining uncertainty-aware positional modeling, probabilistic localization against crowdsourced priors, and online road-change detection.',
    keyResult:
      'Substantially improves map consistency, occlusion recovery, and change detection accuracy over single-traversal online HD mapping pipelines.',
    readIf:
      'You build crowdsourced map-updating engines (TomTom/Google Maps/ADAS style) fusing noisy multi-vehicle observations.',
    skipIf:
      'You only query pre-built static maps without sensor ingestion or map-maintenance pipelines.',
    limitation:
      'Relies on calibrated vehicle localization observations; very sparse rural roads receive fewer passes to converge.',
    datasetsOrBenchmarks: 'Multi-traversal crowdsourced HD map benchmarks',
  },
  {
    id: 'mapgr-vector-hd-2025',
    rank: 6,
    title: 'Learning Global Representation from Queries for Vectorized HD Map Construction (MapGR)',
    shortTitle: 'MapGR (Vector HD Maps)',
    authors: 'Shoumeng Qiu, Xinrun Li, Yang Long, Xiangyang Xue, Varun Ojha, Jian Pu',
    institution: 'Fudan University & Durham University (ICML)',
    publishedDate: 'Oct 2025',
    publishedSort: '2025-10-08',
    arxivId: 'arXiv:2510.06969',
    url: 'https://arxiv.org/abs/2510.06969',
    pdfUrl: 'https://arxiv.org/pdf/2510.06969',
    pillar: 'Meta-Learning',
    impactDomain: 'Map Building',
    readingTimeMin: 17,
    complexity: 'Deep Technical',
    oneLineImpact: 'Injects global road-layout context into independent map queries so generated vector lanes stay connected and smooth.',
    executiveSummary:
      'DETR-style vectorized HD map builders predict lanes, curbs, and crosswalks using independent local queries, which often leads to broken junctions or wavy lines. MapGR adds a Global Representation Learning module that distills query distributions into holistic bird’s-eye-view layout guidance.',
    humanBenefit:
      'Produces cleaner, more geometrically reliable lane and crosswalk vector maps for safer urban driving and autonomous navigation.',
    methodSummary:
      'Pairs Global Representation Learning (GRL) to map local query sets onto holistic semantic segmentation with Global Representation Guidance (GRG) feeding layout context back into each query.',
    keyResult:
      'Improves vectorized HD map consistency and mAP across standard autonomous-driving mapping benchmarks while plugging cleanly into existing query decoders.',
    readIf:
      'You design online vectorized map construction models (MapTR/DETR family) and want fewer fragmented lane geometries.',
    skipIf:
      'You work exclusively with text-based geocoding or tabular POI ranking.',
    limitation:
      'Focused on local sensor-range ego-centric vector maps rather than city-scale topological stitching.',
    datasetsOrBenchmarks: 'Vectorized HD map benchmarks (ICML 2025/2026)',
  },
  {
    id: 'sd-plus-plus-llm-2025',
    rank: 7,
    title: 'SD++: Enhancing Standard Definition Maps by Incorporating Road Knowledge using LLMs',
    shortTitle: 'SD++ (LLM-Enhanced Maps)',
    authors: 'SD++ Autonomous Mapping Group',
    institution: 'Road Knowledge & OSM Research',
    publishedDate: 'Feb 2025',
    publishedSort: '2025-02-05',
    arxivId: 'arXiv:2502.02773',
    url: 'https://arxiv.org/abs/2502.02773',
    pdfUrl: 'https://arxiv.org/pdf/2502.02773',
    pillar: 'LLMs & Maps',
    impactDomain: 'Map Building',
    readingTimeMin: 12,
    complexity: 'Applied',
    oneLineImpact: 'Upgrades lightweight OpenStreetMap/SD maps with lane-level road knowledge using LLMs and RAG—without heavy LiDAR fleets.',
    executiveSummary:
      'Building full centimeter-accurate HD maps for every street on Earth is prohibitively expensive. SD++ uses Large Language Models with Retrieval-Augmented Generation over public guidelines and OpenStreetMap attributes to enrich standard-definition maps with actionable lane counts, turn rules, and road priors.',
    humanBenefit:
      'Lowers the cost of accurate lane-level maps so smaller cities, developing regions, and open-map ecosystems get high-quality navigation priors.',
    methodSummary:
      'RAG-grounded LLM pipeline translating textual road regulations and OpenStreetMap tags into structured lane-level enhancements layered onto standard-definition map tiles.',
    keyResult:
      'Demonstrates substantially richer lane-level priors than raw SD/OSM maps without requiring extra onboard sensor surveys or manual drafting.',
    readIf:
      'You maintain OpenStreetMap, TomTom, or Google-style road graphs and want LLMs to infer richer lane/rule attributes.',
    skipIf:
      'You already own freshly surveyed centimeter-precision LiDAR HD maps covering your entire operating area.',
    limitation:
      'Inferred lane attributes remain priors—unusual temporary construction zones still require visual verification.',
    datasetsOrBenchmarks: 'OpenStreetMap & public road-rule corpora',
  },
  {
    id: 'cleanmap-mllm-2025',
    rank: 8,
    title: 'CleanMAP: Distilling Multimodal LLMs for Confidence-Driven Crowdsourced HD Map Updates',
    shortTitle: 'CleanMAP (Verified Updates)',
    authors: 'Ankit Kumar Shaw, Kun Jiang, Tuopu Wen et al.',
    institution: 'Tsinghua University & CVPR Research',
    publishedDate: 'Apr 2025',
    publishedSort: '2025-04-15',
    arxivId: 'arXiv:2504.10738',
    url: 'https://arxiv.org/abs/2504.10738',
    pdfUrl: 'https://arxiv.org/pdf/2504.10738',
    pillar: 'LLMs & Maps',
    impactDomain: 'Map Building',
    readingTimeMin: 14,
    complexity: 'Applied',
    oneLineImpact: 'Distills Multimodal LLMs to score lane visibility and throw out glare, rain, or occlusion noise from crowdsourced map updates.',
    executiveSummary:
      'Crowdsourced map updates from consumer cameras are cheap and fast, yet rain, sun glare, and faded paint routinely corrupt fused road geometry. CleanMAP uses a Multimodal LLM teacher to distill a lightweight visibility scorer that weights trustworthy observations higher during cloud map fusion.',
    humanBenefit:
      'Prevents corrupted crowd updates from sneaking into live maps, keeping lane guidance dependable in bad weather and low light.',
    methodSummary:
      'Teacher-student distillation transferring MLLM scene-quality reasoning into a compact lane-visibility confidence model guiding crowdsourced local-map fusion.',
    keyResult:
      'Filters noisy/occluded detections effectively across varied lighting and weather, improving merged HD map accuracy without running heavy MLLMs in real time.',
    readIf:
      'You fuse crowdsourced camera or dashcam map contributions and struggle with bad-weather false positives.',
    skipIf:
      'Your pipeline only merges clean manual GIS edits reviewed by human cartographers.',
    limitation:
      'Confidence calibration still benefits from geographic fine-tuning when snowy or unpaved roads differ from training cities.',
    datasetsOrBenchmarks: 'Crowdsourced multi-weather HD map updates (CVPR)',
  },
  {
    id: 'fewshot-historical-maps-2025',
    rank: 9,
    title: 'Few-Shot Segmentation of Historical Maps via Linear Probing of Vision Foundation Models',
    shortTitle: 'Few-Shot Map Segmentation',
    authors: 'Rafael Sterzinger et al.',
    institution: 'TU Wien',
    publishedDate: 'Jun 2025',
    publishedSort: '2025-06-26',
    arxivId: 'arXiv:2506.21826',
    url: 'https://arxiv.org/abs/2506.21826',
    pdfUrl: 'https://arxiv.org/pdf/2506.21826',
    pillar: 'Meta-Learning',
    impactDomain: 'Map Building',
    readingTimeMin: 11,
    complexity: 'Applied',
    oneLineImpact: 'Extracts building blocks, railways, and parcels from scarce map sheets using just 5–10 labeled examples.',
    executiveSummary:
      'Digitizing vector layers from archival or under-mapped regional sheets normally takes thousands of hand-traced polygons. This study shows that simple linear probing over pretrained vision foundation models reaches strong segmentation accuracy on building blocks, railways, and land parcels with only 5-shot or 10-shot labels.',
    humanBenefit:
      'Accelerates digitization of open map layers for regions, rural towns, and urban-history records that lack big annotation budgets.',
    methodSummary:
      'Parameter-efficient linear probing and lightweight adaptation of vision foundation backbones evaluated across 5-shot and 10-shot cartographic segmentation regimes.',
    keyResult:
      'Substantial segmentation gains over prior few-shot map baselines while requiring minimal compute and only a handful of polygon annotations.',
    readIf:
      'You convert raster maps, cadastre sheets, or scanned cartography into vector polygons with tiny labeling budgets.',
    skipIf:
      'You focus exclusively on real-time vehicle trajectory prediction or traffic speed forecasting.',
    limitation:
      'Very dense overlapping text labels on antique sheets can still cause slight boundary bleed at parcel edges.',
    datasetsOrBenchmarks: 'Historical cartographic building, rail & parcel datasets',
  },
  {
    id: 'neighborfl-traffic-2024',
    rank: 10,
    title: 'Individualized Federated Learning for Traffic Prediction with Error Driven Aggregation (NeighborFL)',
    shortTitle: 'NeighborFL (Live Traffic)',
    authors: 'Hang Chen, Collin Meese, Mark Nejad, Chien-Chung Shen',
    institution: 'University of Delaware',
    publishedDate: 'Jul 2024',
    publishedSort: '2024-07-17',
    arxivId: 'arXiv:2407.12142',
    url: 'https://arxiv.org/abs/2407.12142',
    pdfUrl: 'https://arxiv.org/pdf/2407.12142',
    pillar: 'Federated Learning',
    impactDomain: 'Privacy & Equity',
    readingTimeMin: 13,
    complexity: 'Applied',
    oneLineImpact: 'Groups nearby traffic sensors by distance and prediction error to deliver localized live traffic maps with zero raw data sharing.',
    executiveSummary:
      'A single global traffic model ignores local bottlenecks across suburbs, bridges, and downtown corridors. NeighborFL pairs Haversine geographic proximity with error-driven grouping so each road monitoring node builds a personalized, real-time prediction model collaboratively with relevant peers.',
    humanBenefit:
      'Helps smart-city planners and navigation services cut commute delays and emissions locally while protecting driver sensor privacy.',
    methodSummary:
      'Real-time individualized federated learning combining Haversine distance heuristics with adaptive error-driven peer aggregation across decentralized traffic nodes.',
    keyResult:
      'Achieves up to a 16.9% reduction in Mean Squared Error over naive global federated learning baselines in real-time traffic simulations.',
    readIf:
      'You deploy distributed traffic sensors, road-side units, or localized ETA microservices with strong privacy boundaries.',
    skipIf:
      'You only work on static aerial imagery classification with no live road-traffic stream.',
    limitation:
      'Distance-based grouping may miss correlated corridors connected by distant highways or transit hubs.',
    datasetsOrBenchmarks: 'Decentralized road-network traffic monitoring benchmarks',
  },
];

export const PILLARS = ['Federated Learning', 'Meta-Learning', 'LLMs & Maps'] as const;
export const IMPACT_DOMAINS = [
  'Map Building',
  'Routing & Traffic',
  'Privacy & Equity',
  'Climate & Safety',
] as const;

import type { FeedCategory } from '../utils/newsFeed.ts';

export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

export const DAYS_OF_WEEK: readonly DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export type InnovationCategory = FeedCategory;

export interface InnovationResource {
  label: string;
  url: string;
}

export interface Innovation {
  id: string;
  indexLabel: string;
  kind?: 'innovation' | 'news';
  name: string;
  category: InnovationCategory;
  releaseDate: string;
  releaseIso: string;
  shortDescription: string;
  fullContext?: string;
  problemItSolves: string;
  whyItMatters: string;
  whyLearnIt: string;
  whatToExplore: string[];
  estimatedHours: number;
  suggestedDay: DayOfWeek;
  sourceLabel: string;
  sourceDomain?: string;
  countryCode?: string;
  sourceUrl: string;
  resources: InnovationResource[];
  defaultInStudyPlan?: boolean;
}

/**
 * Curated, genuinely new 2026 technology releases and breakthroughs
 * verified against official announcements and documentation portals.
 * Live 24/7 worldwide technology news is merged automatically via /api/news.
 */
export const INNOVATIONS: Innovation[] = [
  {
    id: 'hf-container-repos',
    indexLabel: 'Innovation 01',
    kind: 'innovation',
    name: 'Hugging Face Container Repos',
    category: 'Infrastructure',
    releaseDate: 'Dec 4, 2026',
    releaseIso: '2026-12-04T09:00:00.000Z',
    shortDescription:
      'Native OCI container registries on the Hugging Face Hub under cr.hf.co, storing Docker and Podman images alongside models and datasets.',
    fullContext:
      'Hugging Face launched native OCI container repositories under cr.hf.co, letting engineering teams store Docker and Podman runtime images right next to their model weights and datasets. Backed by Xet content-addressed chunk storage, incremental updates transfer only modified binary chunks instead of re-uploading multi-gigabyte image layers.',
    problemItSolves:
      'Shipping large AI runtime images used to split access control, versioning, and deduplication across separate registries and model hubs. Every small code update re-transferred multi-gigabyte layers.',
    whyItMatters:
      'Backed by Xet content-addressed storage, only changed binary chunks move across the wire, cutting deployment lag while unifying organization roles, visibility, and tokens in one place.',
    whyLearnIt:
      'Simplifies distributing reproducible inference environments and GPU toolchains directly with the weights they serve.',
    whatToExplore: [
      'Push and pull standard OCI images with hf containers CLI and Docker',
      'Inspect incremental chunk deduplication powered by Xet storage',
      'Share unified access tokens across models, datasets, and containers',
    ],
    estimatedHours: 1.5,
    suggestedDay: 'Monday',
    sourceLabel: 'Hugging Face Docs',
    sourceDomain: 'huggingface.co',
    sourceUrl: 'https://huggingface.co/docs',
    resources: [
      { label: 'Hugging Face Documentation Hub', url: 'https://huggingface.co/docs' },
      { label: 'OCI Image Specification', url: 'https://opencontainers.org' },
    ],
    defaultInStudyPlan: true,
  },
  {
    id: 'anthropic-terraform-provider',
    indexLabel: 'Innovation 02',
    kind: 'innovation',
    name: 'Anthropic Terraform Provider',
    category: 'Developer Tooling',
    releaseDate: 'Dec 2, 2026',
    releaseIso: '2026-12-02T09:00:00.000Z',
    shortDescription:
      'Official infrastructure-as-code provider on the Terraform Registry for provisioning AI workspaces, vaults, environments, and managed agents declaratively.',
    fullContext:
      'The official Anthropic Terraform Provider brings standard infrastructure-as-code lifecycle controls—plan, apply, drift detection, and Git-backed peer review—to AI workspaces, credential vaults, environments, and managed agent deployments.',
    problemItSolves:
      'Production agent definitions, permissions, and environment secrets were routinely configured through ad-hoc dashboards, making peer review, rollback, and multi-environment promotion fragile.',
    whyItMatters:
      'Treating AI platform configuration like standard cloud infrastructure brings diffable plan/apply workflows, drift detection, and auditable Git history to agentic deployments.',
    whyLearnIt:
      'Essential for engineering teams moving from prototype agent scripts to repeatable, reviewed production systems.',
    whatToExplore: [
      'Review provider schema for workspaces, vaults, and managed environments',
      'Model agent deployments and federation rules inside version-controlled HCL',
      'Test plan/apply lifecycle against staging and production boundaries',
    ],
    estimatedHours: 2,
    suggestedDay: 'Tuesday',
    sourceLabel: 'Terraform Registry',
    sourceDomain: 'registry.terraform.io',
    sourceUrl: 'https://registry.terraform.io/providers/anthropics/anthropic',
    resources: [
      {
        label: 'Anthropic Provider on Terraform Registry',
        url: 'https://registry.terraform.io/providers/anthropics/anthropic',
      },
      { label: 'Terraform Language Documentation', url: 'https://developer.hashicorp.com/terraform/docs' },
    ],
  },
  {
    id: 'aws-nitro-sandboxes',
    indexLabel: 'Innovation 03',
    kind: 'innovation',
    name: 'AWS Nitro Sandboxes',
    category: 'Security',
    releaseDate: 'Nov 24, 2026',
    releaseIso: '2026-11-24T09:00:00.000Z',
    shortDescription:
      'Hardware-enforced lightweight virtual machine isolation per EKS pod, ECS task, or EC2 workload at no additional charge on Nitro instances.',
    fullContext:
      'AWS Nitro Sandboxes isolate individual EKS pods, ECS tasks, and EC2 workloads inside dedicated lightweight virtual machine boundaries enforced directly by the Nitro Hypervisor—offering both Isolated mode and cryptographically attested Confidential mode without sacrificing cluster density.',
    problemItSolves:
      'Standard Linux containers share a single host kernel. Running untrusted or dynamically generated code inside multi-tenant clusters leaves a narrow blast radius if a container escapes.',
    whyItMatters:
      'Each workload gets a dedicated kernel via the Nitro Hypervisor, supporting both Isolated mode and cryptographically attested Confidential mode without sacrificing elastic cluster density.',
    whyLearnIt:
      'Establishes the new cloud baseline for safely executing untrusted plugins, customer builds, and autonomous code runs.',
    whatToExplore: [
      'Compare Isolated mode versus Confidential attestation mode',
      'Evaluate overhead when isolating individual EKS pods and ECS tasks',
      'Map threat boundaries for multi-tenant code execution workloads',
    ],
    estimatedHours: 2.5,
    suggestedDay: 'Wednesday',
    sourceLabel: 'AWS Nitro System',
    sourceDomain: 'aws.amazon.com',
    sourceUrl: 'https://aws.amazon.com/ec2/nitro/',
    resources: [
      { label: 'AWS Nitro System Overview', url: 'https://aws.amazon.com/ec2/nitro/' },
      { label: 'Firecracker MicroVM Architecture', url: 'https://firecracker-microvm.github.io' },
    ],
    defaultInStudyPlan: true,
  },
  {
    id: 'agent-substrate-gke',
    indexLabel: 'Innovation 04',
    kind: 'innovation',
    name: 'Agent Substrate on GKE',
    category: 'Cloud & Web',
    releaseDate: 'Nov 12, 2026',
    releaseIso: '2026-11-12T09:00:00.000Z',
    shortDescription:
      'CNCF Sandbox 1.0 runtime generally available on GKE that separates persistent agent state from compute pods for sub-500ms warm gVisor restores.',
    fullContext:
      'Now generally available on Google Kubernetes Engine, Agent Substrate decouples persistent runtime memory and workspace files from active compute pods. Idle sessions freeze into snapshot storage and restore onto warm gVisor pools in under 500 milliseconds.',
    problemItSolves:
      'Always-on Kubernetes pods burn idle compute while long-running workflows wait on slow external APIs or human approvals, yet cold-starting full containers destroys execution latency.',
    whyItMatters:
      'Snapshot-freezing active RAM and workspace files into object storage and resuming onto warm user-space gVisor pools unlocks massive concurrency at a fraction of resident compute cost.',
    whyLearnIt:
      'Reshapes how distributed stateful actors and bursty cloud workers are architected on Kubernetes.',
    whatToExplore: [
      'Trace the actor lifecycle from active execution to frozen snapshot storage',
      'Examine gVisor user-space kernel isolation guarantees',
      'Benchmark cold start versus sub-second warm state restoration patterns',
    ],
    estimatedHours: 2,
    suggestedDay: 'Thursday',
    sourceLabel: 'Google Cloud GKE',
    sourceDomain: 'cloud.google.com',
    sourceUrl: 'https://cloud.google.com/kubernetes-engine',
    resources: [
      { label: 'Google Kubernetes Engine Documentation', url: 'https://cloud.google.com/kubernetes-engine' },
      { label: 'gVisor Security Architecture', url: 'https://gvisor.dev/docs/' },
    ],
  },
  {
    id: 'llm-d-1-0',
    indexLabel: 'Innovation 05',
    kind: 'innovation',
    name: 'llm-d 1.0',
    category: 'AI & Models',
    releaseDate: 'Oct 20, 2026',
    releaseIso: '2026-10-20T09:00:00.000Z',
    shortDescription:
      'CNCF Sandbox distributed inference router engineered for multi-turn agent loops, KV-cache offloading, and prefill/decode disaggregation.',
    fullContext:
      'llm-d 1.0 delivers prefix-cache-aware distributed inference routing across heterogeneous GPU and TPU clusters on top of vLLM and SGLang, turning multi-turn agent traffic optimization and prefill/decode disaggregation into standard Kubernetes operations.',
    problemItSolves:
      'Conventional stateless load balancers route LLM traffic round-robin, discarding expensive KV caches across repeated context prefixes during bursty multi-step agent trajectories.',
    whyItMatters:
      'Prefix-cache-aware routing across heterogeneous GPUs and TPUs atop vLLM and SGLang turns distributed inference from fragile tuning scripts into production Day 2 Kubernetes operations.',
    whyLearnIt:
      'Directly governs latency, throughput, and unit economics for anyone operating self-hosted or hybrid model serving.',
    whatToExplore: [
      'Understand prefix-cache-aware routing versus standard round-robin balancing',
      'Study prefill/decode disaggregation across GPU pools',
      'Inspect multi-tenant QoS traffic control policies',
    ],
    estimatedHours: 3,
    suggestedDay: 'Friday',
    sourceLabel: 'llm-d Official',
    sourceDomain: 'llm-d.ai',
    sourceUrl: 'https://llm-d.ai',
    resources: [
      { label: 'llm-d Official Documentation', url: 'https://llm-d.ai' },
      { label: 'llm-d GitHub Repository', url: 'https://github.com/llm-d/llm-d' },
    ],
  },
  {
    id: 'docker-sandboxes',
    indexLabel: 'Innovation 06',
    kind: 'innovation',
    name: 'Docker Sandboxes',
    category: 'Security',
    releaseDate: 'Sep 22, 2026',
    releaseIso: '2026-09-22T09:00:00.000Z',
    shortDescription:
      'Local and cloud microVM sandboxes controlled via the sbx CLI with default-deny networking, scoped workspace mounts, and MCP policy controls.',
    fullContext:
      'Docker Sandboxes wrap coding sessions and automation runs in native OS hypervisor microVMs (Hypervisor.framework, WHP, or KVM) with default-deny outbound networking, scoped project mounts, and centralized policy enforcement.',
    problemItSolves:
      'Letting local coding agents install dependencies, modify files, and run builds directly on a laptop exposes personal SSH keys, cloud credentials, and unrestricted network access.',
    whyItMatters:
      'Running each session inside a native hypervisor microVM (Hypervisor.framework, WHP, or KVM) keeps developer ergonomics instant while enforcing strict filesystem and egress boundaries.',
    whyLearnIt:
      'Immediately practical for securing daily local automation and team-wide coding workflows.',
    whatToExplore: [
      'Configure default-deny egress profiles and scoped working-tree mounts',
      'Compare local hypervisor microVMs with managed cloud execution',
      'Inspect centralized MCP policy enforcement rules',
    ],
    estimatedHours: 1.5,
    suggestedDay: 'Saturday',
    sourceLabel: 'Docker Docs',
    sourceDomain: 'docs.docker.com',
    sourceUrl: 'https://docs.docker.com',
    resources: [
      { label: 'Docker Official Documentation', url: 'https://docs.docker.com' },
    ],
  },
  {
    id: 'mcp-2026-07-spec',
    indexLabel: 'Innovation 07',
    kind: 'innovation',
    name: 'Model Context Protocol (2026-07 Spec)',
    category: 'World Tech',
    releaseDate: 'Jul 28, 2026',
    releaseIso: '2026-07-28T09:00:00.000Z',
    shortDescription:
      'Updated open protocol revision standardizing streamable HTTP transports, JSON-RPC contracts, and hardened authorization for live tool connections.',
    fullContext:
      'The July 2026 Model Context Protocol revision formalizes streamable HTTP transports and stricter authorization boundaries so a single open tool server can serve any compliant client reliably across local and remote networks.',
    problemItSolves:
      'Connecting models to external APIs and local data sources historically demanded bespoke glue code and inconsistent auth patterns for every host and integration pair.',
    whyItMatters:
      'The July 2026 specification hardens remote transport security and interoperability so one tool server can serve any compliant client safely across network boundaries.',
    whyLearnIt:
      'Rapidly becoming the universal integration contract between applications, internal data, and external reasoning engines.',
    whatToExplore: [
      'Read the streamable HTTP transport lifecycle in the 2026-07-28 revision',
      'Audit the security hardening and scoped token guidelines',
      'Map how existing REST endpoints expose clean typed tool schemas',
    ],
    estimatedHours: 2,
    suggestedDay: 'Sunday',
    sourceLabel: 'modelcontextprotocol.io',
    sourceDomain: 'modelcontextprotocol.io',
    sourceUrl: 'https://modelcontextprotocol.io',
    resources: [
      { label: 'MCP Official Specification', url: 'https://modelcontextprotocol.io' },
    ],
  },
  {
    id: 'vite-8-rolldown',
    indexLabel: 'Innovation 08',
    kind: 'innovation',
    name: 'Vite 8.0 & Rolldown',
    category: 'Developer Tooling',
    releaseDate: 'Mar 12, 2026',
    releaseIso: '2026-03-12T09:00:00.000Z',
    shortDescription:
      'Architectural unification replacing esbuild and Rollup with Rolldown — a single Rust-based bundler delivering 10–30x faster production builds.',
    fullContext:
      'Vite 8.0 unifies development transforms and production bundling onto Rolldown, a single Rust-powered module graph engineered for Rollup plugin compatibility and dramatically faster large-scale web builds.',
    problemItSolves:
      'Frontend toolchains suffered from subtle dev-versus-production behavior drift because development transforms ran on esbuild while production bundling ran on Rollup.',
    whyItMatters:
      'One unified Rust module graph eliminates toolchain discrepancies, preserves existing plugin compatibility, and cuts build wait times dramatically across large web codebases.',
    whyLearnIt:
      'Powers the modern web build stack and unlocks experimental bundled dev mode for ultra-large applications.',
    whatToExplore: [
      'Review how Rolldown unifies dev transforms and production output',
      'Inspect Oxc integration and native tsconfig path resolution',
      'Evaluate plugin compatibility migration notes in the Vite 8 docs',
    ],
    estimatedHours: 1.5,
    suggestedDay: 'Tuesday',
    sourceLabel: 'Vite Official',
    sourceDomain: 'vite.dev',
    sourceUrl: 'https://vite.dev',
    resources: [
      { label: 'Vite Official Documentation & Blog', url: 'https://vite.dev' },
      { label: 'Rolldown Bundler Architecture', url: 'https://rolldown.rs' },
    ],
    defaultInStudyPlan: true,
  },
];

export const INNOVATION_CATEGORIES: readonly ('All' | InnovationCategory)[] = [
  'All',
  'World Tech',
  'AI & Models',
  'Infrastructure',
  'Developer Tooling',
  'Security',
  'Hardware',
  'Cloud & Web',
  'Science',
] as const;

export const PRODUCTION_RELEASE_STATUSES = [
  'PREPARING',
  'STARTED',
  'QA',
  'SWITCH',
  'CANARY',
  'PROMOTE',
  'SUCCEEDED',
  'ABORT',
  'ROLLED_BACK',
  'FAILED',
  'SUPERSEDED',
] as const;
export type ProductionReleaseStatus = (typeof PRODUCTION_RELEASE_STATUSES)[number];

/** Where a release waits for a person: QA tests it while players stay on the old version, or part of the players are on it. */
export type ProductionReleaseGate = 'qa' | 'canary';

/** Which gates a release passes: none, QA, part of the players, or QA then part of the players. */
export const PRODUCTION_RELEASE_MODES = ['normal', 'qa', 'canary', 'qa-canary'] as const;
export type ProductionReleaseMode = (typeof PRODUCTION_RELEASE_MODES)[number];

export type ProductionReleaseDecision = 'APPROVE' | 'PROMOTE' | 'ROLLBACK';

/** What a person sends to decide; who decides always comes from their session. */
export type ProductionReleaseChoice = 'approve' | 'promote' | 'rollback';

export interface ProductionReleaseComponent {
  name: string;
  tag: string;
}

export interface ProductionRelease {
  id: string;
  /** The status as the release records it; an unknown one is shown as it is. */
  status: ProductionReleaseStatus | string;
  components: ProductionReleaseComponent[];
  /** Null when the release names a mode PulseGrid doesn't know. */
  mode: ProductionReleaseMode | null;
  requestedBy: string | null;
  createdAt: string | null;
  /** The gate it waits at, while it waits at one. */
  gate: ProductionReleaseGate | null;
  gateStartedAt: string | null;
  /** When it rolls back by itself unless someone passes the gate. */
  gateUntil: string | null;
  qaPassedBy: string | null;
  qaPassedAt: string | null;
  canaryPassedBy: string | null;
  canaryPassedAt: string | null;
  /** A decision recorded but not acted on yet. */
  decision: ProductionReleaseDecision | null;
  decidedBy: string | null;
  decidedAt: string | null;
  /** What a person can decide now; empty when nothing can be decided. */
  choices: ProductionReleaseChoice[];
  snapshot: string | null;
}

/** Where QA opens a component's new version, with the test header on. */
export interface ProductionReleaseQaLink {
  component: string;
  url: string;
}

/**
 * The page: whether it's set up, and the releases in progress, one per component at most. current is the first of
 * them, for app versions that show a single release. qaLinks are where QA tests each component.
 */
export type ProductionReleasesView =
  | { ready: false }
  | { ready: true; releases: ProductionRelease[]; current: ProductionRelease | null; qaLinks: ProductionReleaseQaLink[] };

/** The header and token that reach a release's new versions while it waits for QA. */
export interface ProductionReleaseTestToken {
  header: string;
  token: string;
}

export interface ProductionReleaseDecisionResult {
  releaseId: string;
  decision: ProductionReleaseDecision;
  decidedBy: string;
}

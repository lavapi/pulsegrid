import type { AttributeValue } from '@aws-sdk/client-dynamodb';
import {
  PRODUCTION_RELEASE_MODES,
  type ProductionRelease,
  type ProductionReleaseChoice,
  type ProductionReleaseComponent,
  type ProductionReleaseDecision,
  type ProductionReleaseGate,
  type ProductionReleaseMode,
} from '@pulsegrid/shared';

export type ReleaseItem = Record<string, AttributeValue>;

/** Each component's release in progress is named by a CURRENT#<component> pointer item. */
export const currentPointerId = (component: string): string => `CURRENT#${component}`;

/** Pointer items (CURRENT#…, SERVICE#…) share the table with the releases. */
export const isPointer = (item: ReleaseItem): boolean => (item['id']?.S ?? '').includes('#');

const GATES: Record<string, ProductionReleaseGate> = { QA: 'qa', CANARY: 'canary' };

/** What each status lets a person decide, as the decide function allows it. */
const CHOICES: Record<string, ProductionReleaseChoice[]> = {
  QA: ['approve', 'rollback'],
  SWITCH: ['rollback'],
  CANARY: ['promote', 'rollback'],
  PROMOTE: ['rollback'],
};

const ENDED = new Set(['SUCCEEDED', 'FAILED', 'ROLLED_BACK', 'SUPERSEDED']);

const DECISIONS = new Set<ProductionReleaseDecision>(['APPROVE', 'PROMOTE', 'ROLLBACK']);

const MODES = new Set<string>(PRODUCTION_RELEASE_MODES);

const text = (item: ReleaseItem, name: string): string | null => {
  const value = item[name];
  const raw = value?.S ?? value?.N;
  return raw === undefined || raw === '' ? null : raw;
};

/** Unix seconds, stored as a string or a number, as an ISO time; null when missing, zero or not a time. */
const time = (item: ReleaseItem, name: string): string | null => {
  const seconds = Number(text(item, name));
  return text(item, name) !== null && Number.isFinite(seconds) && seconds > 0
    ? new Date(seconds * 1000).toISOString()
    : null;
};

const json = (item: ReleaseItem, name: string): unknown => {
  try {
    return JSON.parse(text(item, name) ?? 'null') as unknown;
  } catch {
    return null;
  }
};

const components = (item: ReleaseItem): ProductionReleaseComponent[] => {
  const tags = json(item, 'tags');
  if (!tags || typeof tags !== 'object' || Array.isArray(tags)) {
    return [];
  }
  return Object.entries(tags)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .map(([name, tag]) => ({ name, tag }))
    .sort((left, right) => left.name.localeCompare(right.name));
};

const decision = (item: ReleaseItem): ProductionReleaseDecision | null => {
  const value = text(item, 'decision')?.toUpperCase() as ProductionReleaseDecision | undefined;
  return value && DECISIONS.has(value) ? value : null;
};

/** Releases recorded before modes passed both gates, as the release workflow reads them. */
const mode = (item: ReleaseItem): ProductionReleaseMode | null => {
  const value = text(item, 'mode') ?? 'qa-canary';
  return MODES.has(value) ? (value as ProductionReleaseMode) : null;
};

/** The release item as the page shows it; the per-service deployment details stay out. */
export const toRelease = (item: ReleaseItem): ProductionRelease => {
  const status = text(item, 'status') ?? 'UNKNOWN';
  const decided = decision(item);
  const gate = GATES[status] ?? null;
  return {
    id: text(item, 'id') ?? '',
    status,
    components: components(item),
    mode: mode(item),
    requestedBy: text(item, 'requested_by'),
    createdAt: time(item, 'created_at'),
    gate,
    gateStartedAt: gate ? time(item, 'gate_started_at') : null,
    gateUntil: gate ? time(item, 'gate_until') : null,
    qaPassedBy: text(item, 'qa_passed_by'),
    qaPassedAt: time(item, 'qa_passed_at'),
    canaryPassedBy: text(item, 'canary_passed_by'),
    canaryPassedAt: time(item, 'canary_passed_at'),
    decision: decided,
    decidedBy: text(item, 'decided_by'),
    decidedAt: time(item, 'decided_at'),
    choices: decided ? [] : (CHOICES[status] ?? []),
    snapshot: text(item, 'snapshot'),
  };
};

export const pointedReleaseId = (item: ReleaseItem | undefined): string | null =>
  item ? text(item, 'release_id') : null;

/** Still in progress: not yet live, rolled back, failed or replaced by a newer release. */
export const isInFlight = (release: ProductionRelease): boolean => !ENDED.has(release.status);

/** Newest first by when they started; releases without a start time go last. */
export const newestFirst = (releases: ProductionRelease[], limit: number): ProductionRelease[] =>
  [...releases]
    .sort((left, right) => (right.createdAt ?? '').localeCompare(left.createdAt ?? ''))
    .slice(0, limit);

/** A release at a gate that nobody has passed or rolled back yet. */
export const isWaiting = (release: ProductionRelease | null): release is ProductionRelease =>
  release !== null && release.gate !== null && release.decision === null;

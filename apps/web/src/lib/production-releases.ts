import type { ProductionRelease, ProductionReleaseMode } from '@pulsegrid/shared';
import type { Tone } from './tone';

const STATUSES: Record<string, { label: string; tone: Tone }> = {
  PREPARING: { label: 'Preparing', tone: 'primary' },
  STARTED: { label: 'Starting new versions', tone: 'primary' },
  QA: { label: 'Waiting for QA', tone: 'warning' },
  SWITCH: { label: 'Moving part of the players', tone: 'primary' },
  CANARY: { label: 'On part of the players', tone: 'warning' },
  PROMOTE: { label: 'Moving everyone', tone: 'primary' },
  SUCCEEDED: { label: 'Live', tone: 'success' },
  ABORT: { label: 'Rolling back', tone: 'danger' },
  ROLLED_BACK: { label: 'Rolled back', tone: 'danger' },
  FAILED: { label: 'Failed', tone: 'danger' },
  SUPERSEDED: { label: 'Replaced by a newer release', tone: 'neutral' },
};

const MODES: Record<ProductionReleaseMode, string> = {
  normal: 'Normal: everyone at once',
  qa: 'QA first, then everyone',
  canary: 'Part of the players first',
  'qa-canary': 'QA, then part of the players',
};

/** How the release goes out, in plain words. */
export const releaseMode = (mode: ProductionReleaseMode | null): string => (mode ? MODES[mode] : 'Unknown');

/** A mode PulseGrid doesn't know shows every gate, rather than hide one the release may pass. */
const passesQa = (mode: ProductionReleaseMode | null): boolean => mode !== 'normal' && mode !== 'canary';
const passesCanary = (mode: ProductionReleaseMode | null): boolean => mode !== 'normal' && mode !== 'qa';

/** Without the canary, the switch moves every player at once. */
export const releaseStatus = (status: string, mode: ProductionReleaseMode | null = null): { label: string; tone: Tone } =>
  status === 'SWITCH' && !passesCanary(mode)
    ? { label: 'Moving everyone', tone: 'primary' }
    : (STATUSES[status] ?? { label: status, tone: 'neutral' });

type ReleaseStageName = 'QA' | 'Part of the players' | 'Everyone' | 'Live';

/** The steps a release in this mode goes through on its way to every player. */
export const releaseStages = (mode: ProductionReleaseMode | null): ReleaseStageName[] => [
  ...(passesQa(mode) ? (['QA'] as const) : []),
  ...(passesCanary(mode) ? (['Part of the players'] as const) : []),
  'Everyone',
  'Live',
];

const STAGE_OF: Record<string, (stages: ReleaseStageName[], canary: boolean) => ReleaseStageName | undefined> = {
  PREPARING: (stages) => stages[0],
  STARTED: (stages) => stages[0],
  QA: () => 'QA',
  SWITCH: (_, canary) => (canary ? 'Part of the players' : 'Everyone'),
  CANARY: () => 'Part of the players',
  PROMOTE: () => 'Everyone',
  SUCCEEDED: () => 'Live',
};

/** Which of releaseStages(mode) the release is at; null once it went back or was replaced. */
export const releaseStage = (status: string, mode: ProductionReleaseMode | null = null): number | null => {
  const stages = releaseStages(mode);
  const stage = STAGE_OF[status]?.(stages, passesCanary(mode));
  const index = stage ? stages.indexOf(stage) : -1;
  return index >= 0 ? index : null;
};

const ENDED = new Set(['SUCCEEDED', 'ROLLED_BACK', 'FAILED', 'SUPERSEDED']);

/** Whether a release is still moving, so the page checks on it every 10 seconds. */
export const isInFlight = (releases: ProductionRelease[]): boolean =>
  releases.some((release) => !ENDED.has(release.status));

/** At a gate, with nobody having decided yet. */
export const isWaiting = (release: ProductionRelease): boolean => release.gate !== null && !release.decision;

const PENDING: Record<string, string> = { APPROVE: 'Approved', PROMOTE: 'Promoted', ROLLBACK: 'Rolled back' };

/** Who passed the gates and who decided, such as "QA approved by ada · Promoted by bo". */
export const decisionText = (
  release: Pick<ProductionRelease, 'qaPassedBy' | 'canaryPassedBy' | 'decision' | 'decidedBy'>,
): string | null => {
  const parts = [
    release.qaPassedBy && `QA approved by ${release.qaPassedBy}`,
    release.canaryPassedBy && `Promoted by ${release.canaryPassedBy}`,
    release.decision && `${PENDING[release.decision]}${release.decidedBy ? ` by ${release.decidedBy}` : ''}`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
};

/** How long until the release rolls back by itself, such as "5 h 12 min". */
export const timeLeft = (until: string, now: number): string | null => {
  const minutes = Math.ceil((new Date(until).getTime() - now) / 60_000);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours} h ${rest} min` : `${rest} min`;
};

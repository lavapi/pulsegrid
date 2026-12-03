import type { ProductionRelease } from '@pulsegrid/shared';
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

export const releaseStatus = (status: string): { label: string; tone: Tone } =>
  STATUSES[status] ?? { label: status, tone: 'neutral' };

/** The steps a release goes through on its way to every player. */
export const RELEASE_STAGES = ['QA', 'Part of the players', 'Everyone', 'Live'] as const;

const STAGE_OF: Record<string, number> = {
  PREPARING: 0,
  STARTED: 0,
  QA: 0,
  SWITCH: 1,
  CANARY: 1,
  PROMOTE: 2,
  SUCCEEDED: 3,
};

/** Which of RELEASE_STAGES the release is at; null once it went back or was replaced. */
export const releaseStage = (status: string): number | null => STAGE_OF[status] ?? null;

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

import type { ProductionRelease } from '@pulsegrid/shared';
import { describe, expect, it } from 'vitest';
import { decisionText, isInFlight, isWaiting, releaseStage, releaseStatus, timeLeft } from './production-releases';

const release = (status: string, fields: Partial<ProductionRelease> = {}): ProductionRelease => ({
  id: 'r',
  status,
  components: [],
  requestedBy: null,
  createdAt: null,
  gate: null,
  gateStartedAt: null,
  gateUntil: null,
  qaPassedBy: null,
  qaPassedAt: null,
  canaryPassedBy: null,
  canaryPassedAt: null,
  decision: null,
  decidedBy: null,
  decidedAt: null,
  choices: [],
  snapshot: null,
  ...fields,
});

describe('production releases', () => {
  it('counts down to the automatic rollback', () => {
    const now = Date.parse('2026-12-03T12:28:00Z');
    expect(timeLeft('2026-12-03T17:40:00Z', now)).toBe('5 h 12 min');
    expect(timeLeft('2026-12-03T12:40:00Z', now)).toBe('12 min');
    expect(timeLeft('2026-12-03T12:00:00Z', now)).toBeNull();
  });

  it('names statuses plainly, and shows unknown ones as they are', () => {
    expect(releaseStatus('QA')).toEqual({ label: 'Waiting for QA', tone: 'warning' });
    expect(releaseStatus('CANARY')).toEqual({ label: 'On part of the players', tone: 'warning' });
    expect(releaseStatus('PAUSED')).toEqual({ label: 'PAUSED', tone: 'neutral' });
  });

  it('places a release on its way to every player', () => {
    expect([releaseStage('STARTED'), releaseStage('QA'), releaseStage('CANARY'), releaseStage('PROMOTE'), releaseStage('SUCCEEDED')]).toEqual([
      0, 0, 1, 2, 3,
    ]);
    expect(releaseStage('ROLLED_BACK')).toBeNull();
  });

  it('keeps checking while any release is still moving', () => {
    expect(isInFlight([release('SUCCEEDED'), release('CANARY')])).toBe(true);
    expect(isInFlight([release('SUCCEEDED'), release('SUPERSEDED')])).toBe(false);
    expect(isInFlight([])).toBe(false);
  });

  it('waits for a person only at a gate nobody decided yet', () => {
    expect(isWaiting(release('QA', { gate: 'qa' }))).toBe(true);
    expect(isWaiting(release('QA', { gate: 'qa', decision: 'APPROVE' }))).toBe(false);
    expect(isWaiting(release('SWITCH'))).toBe(false);
  });

  it('says who passed the gates and who decided', () => {
    expect(decisionText(release('SUCCEEDED', { qaPassedBy: 'ada', canaryPassedBy: 'bo' }))).toBe('QA approved by ada · Promoted by bo');
    expect(decisionText(release('CANARY', { qaPassedBy: 'ada', decision: 'ROLLBACK', decidedBy: 'bo' }))).toBe(
      'QA approved by ada · Rolled back by bo',
    );
    expect(decisionText(release('QA'))).toBeNull();
  });
});

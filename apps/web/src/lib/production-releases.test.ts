import type { ProductionRelease } from '@pulsegrid/shared';
import { describe, expect, it } from 'vitest';
import { decisionText, isInFlight, isWaiting, releaseMode, releaseStage, releaseStages, releaseStatus, timeLeft } from './production-releases';

const release = (status: string, fields: Partial<ProductionRelease> = {}): ProductionRelease => ({
  id: 'r',
  status,
  components: [],
  mode: 'qa-canary',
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

  it('shows only the stages its mode passes', () => {
    expect(releaseStages('normal')).toEqual(['Everyone', 'Live']);
    expect(releaseStages('qa')).toEqual(['QA', 'Everyone', 'Live']);
    expect(releaseStages('canary')).toEqual(['Part of the players', 'Everyone', 'Live']);
    expect(releaseStages(null)).toEqual(['QA', 'Part of the players', 'Everyone', 'Live']);
    expect([releaseStage('STARTED', 'qa'), releaseStage('QA', 'qa'), releaseStage('SWITCH', 'qa'), releaseStage('SUCCEEDED', 'qa')]).toEqual([0, 0, 1, 2]);
    expect([releaseStage('SWITCH', 'normal'), releaseStage('SWITCH', 'canary')]).toEqual([0, 0]);
  });

  it('names the mode, and the switch by where it moves players', () => {
    expect(releaseMode('normal')).toBe('Normal: everyone at once');
    expect(releaseMode(null)).toBe('Unknown');
    expect(releaseStatus('SWITCH', 'qa').label).toBe('Moving everyone');
    expect(releaseStatus('SWITCH', 'qa-canary').label).toBe('Moving part of the players');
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

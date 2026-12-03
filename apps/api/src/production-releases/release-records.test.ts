import { describe, expect, it } from 'vitest';
import { refusalMessage } from './production-releases-errors';
import { loadProductionReleasesSetup } from './production-releases.settings';
import { isInFlight, isPointer, isWaiting, newestFirst, pointedReleaseId, toRelease } from './release-records';

const QA_ITEM = {
  id: { S: 'rel-20261203-0930' },
  status: { S: 'QA' },
  tags: { S: JSON.stringify({ backend: 'main-1a2b3c4' }) },
  mode: { S: 'qa' },
  services: { S: JSON.stringify({ 'player-api': { canary: true } }) },
  requested_by: { S: 'ada@example.test' },
  created_at: { N: '1796290200' },
  gate_started_at: { S: '1796290800' },
  gate_until: { S: '1796319600' },
  snapshot: { S: 'pre-release-rel-20261203-0930' },
};

describe('release records', () => {
  it('reads a release waiting for QA, with times stored as strings or numbers', () => {
    expect(toRelease(QA_ITEM)).toEqual({
      id: 'rel-20261203-0930',
      status: 'QA',
      components: [{ name: 'backend', tag: 'main-1a2b3c4' }],
      mode: 'qa',
      requestedBy: 'ada@example.test',
      createdAt: '2026-12-03T09:30:00.000Z',
      gate: 'qa',
      gateStartedAt: '2026-12-03T09:40:00.000Z',
      gateUntil: '2026-12-03T17:40:00.000Z',
      qaPassedBy: null,
      qaPassedAt: null,
      canaryPassedBy: null,
      canaryPassedAt: null,
      decision: null,
      decidedBy: null,
      decidedAt: null,
      choices: ['approve', 'rollback'],
      snapshot: 'pre-release-rel-20261203-0930',
    });
  });

  it.each([
    ['QA', 'qa', ['approve', 'rollback']],
    ['SWITCH', null, ['rollback']],
    ['CANARY', 'canary', ['promote', 'rollback']],
    ['PROMOTE', null, ['rollback']],
    ['STARTED', null, []],
    ['SUCCEEDED', null, []],
  ])('lets a %s release take only its own decisions', (status, gate, choices) => {
    expect(toRelease({ ...QA_ITEM, status: { S: status } })).toMatchObject({ gate, choices });
  });

  it('records who passed each gate, and offers nothing once a decision waits to be acted on', () => {
    const release = toRelease({
      ...QA_ITEM,
      status: { S: 'CANARY' },
      qa_passed_by: { S: 'qa@example.test' },
      qa_passed_at: { S: '1796292000' },
      decision: { S: 'promote' },
      decided_by: { S: 'lead@example.test' },
      decided_at: { S: '1796295600' },
    });
    expect(release).toMatchObject({
      qaPassedBy: 'qa@example.test',
      qaPassedAt: '2026-12-03T10:00:00.000Z',
      decision: 'PROMOTE',
      decidedBy: 'lead@example.test',
      decidedAt: '2026-12-03T11:00:00.000Z',
      choices: [],
    });
    expect(isWaiting(release)).toBe(false);
  });

  it('reads a release recorded before modes as passing both gates, and an unknown mode as unknown', () => {
    const before = Object.fromEntries(Object.entries(QA_ITEM).filter(([name]) => name !== 'mode'));
    expect(toRelease(before).mode).toBe('qa-canary');
    expect(toRelease({ ...QA_ITEM, mode: { S: 'sideways' } }).mode).toBeNull();
  });

  it('survives broken JSON, unknown decisions and missing fields', () => {
    const release = toRelease({ id: { S: 'r' }, tags: { S: '{not json' }, decision: { S: 'finish' } });
    expect(release).toMatchObject({ components: [], decision: null, createdAt: null, status: 'UNKNOWN', gate: null, choices: [] });
  });

  it('tells pointers from releases, and releases in progress from ended ones', () => {
    expect(pointedReleaseId({ id: { S: 'CURRENT#backend' }, release_id: { S: 'rel-1' } })).toBe('rel-1');
    expect(pointedReleaseId(undefined)).toBeNull();
    expect(isPointer({ id: { S: 'SERVICE#dreamzino-production-player-api' } })).toBe(true);
    expect(isPointer(QA_ITEM)).toBe(false);
    expect(isInFlight(toRelease(QA_ITEM))).toBe(true);
    expect(isInFlight(toRelease({ ...QA_ITEM, status: { S: 'SUPERSEDED' } }))).toBe(false);
    expect(isWaiting(toRelease(QA_ITEM))).toBe(true);
  });

  it('keeps the newest releases first', () => {
    const at = (id: string, createdAt: string | null) => ({ ...toRelease({ id: { S: id } }), createdAt });
    expect(newestFirst([at('a', '2026-01-01'), at('b', null), at('c', '2026-03-01')], 2).map(({ id }) => id)).toEqual([
      'c',
      'a',
    ]);
  });
});

describe('refusalMessage', () => {
  it.each([
    ['no release of backend can take approve now.', "This release can't take that decision now. Refresh to see where it is."],
    ['release rel-1 cannot take promote now (status QA).', "This release can't take that decision now. Refresh to see where it is."],
    ['release rel-1 cannot take approve now (status QA, already decided: ROLLBACK by bo)', 'Someone already decided on this release.'],
    ['No release in progress', 'This release is no longer in progress.'],
    [undefined, "PulseGrid couldn't record the decision. Try again, or use the Release production workflow in GitHub."],
  ])('turns %s into a plain sentence', (refusal, message) => {
    expect(refusalMessage(refusal)).toBe(message);
  });
});

describe('production release settings', () => {
  it('stays off until the role and project are set, and defaults the rest', () => {
    expect(loadProductionReleasesSetup({})).toBeNull();
    expect(
      loadProductionReleasesSetup({
        PRODUCTION_RELEASES_ROLE_ARN: 'arn:aws:iam::860922939595:role/PulseGridProductionReleases',
        PRODUCTION_RELEASES_PROJECT: 'acme',
      }),
    ).toEqual({
      roleArn: 'arn:aws:iam::860922939595:role/PulseGridProductionReleases',
      projectSlug: 'acme',
      region: 'eu-central-1',
      table: 'dreamzino-production-releases',
      decideFunction: 'dreamzino-production-release-decide',
      components: ['backend', 'frontend-next', 'backoffice'],
      testTokenSecret: 'dreamzino-production/release/test-header',
      testHeader: 'X-Release-Test',
      qaLinks: [],
    });
    expect(() => loadProductionReleasesSetup({ PRODUCTION_RELEASES_ROLE_ARN: 'nope' })).toThrow('PRODUCTION_RELEASES_ROLE_ARN');
    expect(() =>
      loadProductionReleasesSetup({ PRODUCTION_RELEASES_COMPONENTS: 'backend,,web' }),
    ).toThrow('PRODUCTION_RELEASES_COMPONENTS');
  });

  it('reads where QA opens each component, and refuses anything but https links', () => {
    const base = {
      PRODUCTION_RELEASES_ROLE_ARN: 'arn:aws:iam::860922939595:role/PulseGridProductionReleases',
      PRODUCTION_RELEASES_PROJECT: 'acme',
    };
    expect(
      loadProductionReleasesSetup({
        ...base,
        PRODUCTION_RELEASES_QA_LINKS: ' frontend-next=https://dreamzino24.com , backoffice=https://production-dashboard.drmback.com',
      })?.qaLinks,
    ).toEqual([
      { component: 'frontend-next', url: 'https://dreamzino24.com' },
      { component: 'backoffice', url: 'https://production-dashboard.drmback.com' },
    ]);
    for (const links of ['frontend-next=http://dreamzino24.com', 'frontend-next', 'web site=https://x.test']) {
      expect(() => loadProductionReleasesSetup({ ...base, PRODUCTION_RELEASES_QA_LINKS: links })).toThrow('PRODUCTION_RELEASES_QA_LINKS');
    }
  });
});

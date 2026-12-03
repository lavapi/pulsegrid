import { safeNext } from '@pulsegrid/shared';
import { describe, expect, it, vi } from 'vitest';
import { ProductionReleaseAlerts } from '../src/production-releases/production-release-alerts';

describe('returning after sign-in', () => {
  it('allows only a path on this site', () => {
    expect(safeNext('/mobile/sign-in?challenge=abc&device=Ada%27s%20iPhone')).toBe('/mobile/sign-in?challenge=abc&device=Ada%27s%20iPhone');
    for (const unsafe of ['//evil.example', '/\\evil.example', 'https://evil.example', 'mobile', '/a b', 42, undefined]) {
      expect(safeNext(unsafe)).toBeNull();
    }
  });
});

describe('production release gate alerts', () => {
  const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const atQa = {
    id: 'rel-1',
    status: 'QA',
    gate: 'qa',
    gateUntil: inHours(8),
    decision: null,
    components: [{ name: 'backend', tag: 'main1a2b3c4d5' }],
  };
  const atCanary = { ...atQa, id: 'rel-2', status: 'CANARY', gate: 'canary', components: [{ name: 'frontend-next', tag: 'abcdef123456' }] };
  const alertsWith = (releases: object[], setOnce = true) => {
    const push = { toPermission: vi.fn() };
    const redis = { set: vi.fn(async () => (setOnce ? 'OK' : null)) };
    const db = { selectFrom: () => ({ select: () => ({ where: () => ({ executeTakeFirst: async () => ({ id: 'tenant-1' }) }) }) }) };
    const alerts = new ProductionReleaseAlerts(
      { current: async () => releases } as never,
      { projectSlug: 'acme' } as never,
      db as never,
      redis as never,
      push as never,
    );
    return { alerts, push, redis };
  };

  it('tells the people who decide, once per gate of each release', async () => {
    const { alerts, push, redis } = alertsWith([atQa, atCanary]);
    await alerts.check();
    expect(redis.set).toHaveBeenCalledWith('production-release:announced:rel-1:qa', '1', 'EX', expect.any(Number), 'NX');
    expect(redis.set).toHaveBeenCalledWith('production-release:announced:rel-2:canary', '1', 'EX', expect.any(Number), 'NX');
    expect(push.toPermission).toHaveBeenCalledWith('tenant-1', 'production.release.decide', 'production_releases', {
      title: 'Production release ready for QA',
      body: expect.stringMatching(
        /^backend main1a2 is ready for QA; players are still on the current version\. Approve or roll it back\. It rolls back by itself in [78] h \d+ min\.$/,
      ),
      path: '/production-releases',
      collapseId: 'release-rel-1',
    });
    expect(push.toPermission).toHaveBeenCalledWith('tenant-1', 'production.release.decide', 'production_releases', {
      title: 'Production release live for part of the players',
      body: expect.stringContaining('frontend-next abcdef1 is live for part of the players. Promote it to everyone or roll it back.'),
      path: '/production-releases',
      collapseId: 'release-rel-2',
    });
  });

  it('stays quiet for a gate already announced, a decided release, or one not at a gate', async () => {
    for (const { alerts, push } of [
      alertsWith([atQa], false),
      alertsWith([{ ...atQa, decision: 'APPROVE' }]),
      alertsWith([{ ...atQa, status: 'SWITCH', gate: null }]),
      alertsWith([]),
    ]) {
      await alerts.check();
      expect(push.toPermission).not.toHaveBeenCalled();
    }
  });
});

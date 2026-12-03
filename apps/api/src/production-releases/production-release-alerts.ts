import type { ProductionRelease, ProductionReleaseGate } from '@pulsegrid/shared';
import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import type { Kysely } from 'kysely';
import { DATABASE } from '../database/database.module';
import type { Database } from '../database/schema';
import { PushNotifier } from '../push/push-notifier';
import { REDIS } from '../redis/redis.module';
import { ProductionReleasesAws } from './production-releases.aws';
import { PRODUCTION_RELEASES_SETUP, type ProductionReleasesSetup } from './production-releases.settings';
import { isWaiting } from './release-records';

/** Long enough to outlast any gate, so each gate of a release is announced once. */
const ANNOUNCED_FOR_SECONDS = 3 * 24 * 60 * 60;

const versions = (release: ProductionRelease): string =>
  release.components.map(({ name, tag }) => `${name} ${tag.slice(0, 7)}`).join(', ') || release.id;

const deadline = (release: ProductionRelease): string => {
  if (!release.gateUntil) return '';
  const minutes = Math.max(0, Math.round((Date.parse(release.gateUntil) - Date.now()) / 60_000));
  return ` It rolls back by itself in ${Math.floor(minutes / 60)} h ${minutes % 60} min.`;
};

const MESSAGES: Record<ProductionReleaseGate, (release: ProductionRelease) => { title: string; body: string }> = {
  qa: (release) => ({
    title: 'Production release ready for QA',
    body: `${versions(release)} is ready for QA; players are still on the current version. Approve or roll it back.${deadline(release)}`,
  }),
  canary: (release) => ({
    title: 'Production release live for part of the players',
    body: `${versions(release)} is live for part of the players. Promote it to everyone or roll it back.${deadline(release)}`,
  }),
};

/** Tells the people who decide production releases, on their phones, when a release reaches a gate. */
@Injectable()
export class ProductionReleaseAlerts {
  constructor(
    private readonly aws: ProductionReleasesAws,
    @Inject(PRODUCTION_RELEASES_SETUP) private readonly setup: ProductionReleasesSetup,
    @Inject(DATABASE) private readonly db: Kysely<Database>,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly push: PushNotifier,
  ) {}

  get enabled(): boolean {
    return this.setup !== null;
  }

  async check(): Promise<void> {
    if (!this.setup) return;
    const waiting = (await this.aws.current()).filter(isWaiting);
    if (waiting.length === 0) return;
    const tenant = await this.db.selectFrom('tenants').select('id').where('slug', '=', this.setup.projectSlug).executeTakeFirst();
    if (!tenant) return;
    for (const release of waiting) {
      const gate = release.gate as ProductionReleaseGate;
      const key = `production-release:announced:${release.id}:${gate}`;
      if ((await this.redis.set(key, '1', 'EX', ANNOUNCED_FOR_SECONDS, 'NX')) !== 'OK') continue;
      this.push.toPermission(tenant.id, 'production.release.decide', 'production_releases', {
        ...MESSAGES[gate](release),
        path: '/production-releases',
        collapseId: `release-${release.id}`,
      });
    }
  }
}

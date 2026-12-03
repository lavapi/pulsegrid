import type {
  ProductionRelease,
  ProductionReleaseChoice,
  ProductionReleaseDecisionResult,
  ProductionReleasesView,
  ProductionReleaseTestToken,
} from '@pulsegrid/shared';
import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Kysely } from 'kysely';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/session/auth-context';
import { DATABASE } from '../database/database.module';
import type { Database } from '../database/schema';
import { TenantDatabase } from '../database/tenant-database';
import { MESSAGES, ProductionReleaseError, refusalMessage } from './production-releases-errors';
import { ProductionReleasesAws } from './production-releases.aws';
import { PRODUCTION_RELEASES_SETUP, type ProductionReleasesSetup } from './production-releases.settings';
import { isPointer, isWaiting, newestFirst, toRelease } from './release-records';

const HISTORY_SIZE = 20;

const DECISIONS = { approve: 'APPROVE', promote: 'PROMOTE', rollback: 'ROLLBACK' } as const;
const ACTIONS = {
  approve: 'production.release.approved',
  promote: 'production.release.promoted',
  rollback: 'production.release.rolled_back',
} as const;
const FAILED_ACTION = 'production.release.decision_failed';
const TOKEN_ACTION = 'production.release.test_token_copied';

/** Why this decision can't be made on this release now, or null when it can. */
const refusalFor = (release: ProductionRelease | undefined, choice: ProductionReleaseChoice): string | null => {
  if (!release) return MESSAGES.noRelease;
  if (release.decision) return MESSAGES.alreadyDecided(release.decidedBy);
  if (!release.choices.includes(choice)) return MESSAGES.notNow;
  return release.components.length === 1 ? null : MESSAGES.cantDecide;
};

/** Production releases at their gates, and the person who approves, promotes or rolls one back. */
@Injectable()
export class ProductionReleasesService {
  private readonly logger = new Logger(ProductionReleasesService.name);

  constructor(
    private readonly aws: ProductionReleasesAws,
    private readonly database: TenantDatabase,
    private readonly audit: AuditService,
    @Inject(DATABASE) private readonly db: Kysely<Database>,
    @Inject(PRODUCTION_RELEASES_SETUP) private readonly setup: ProductionReleasesSetup,
  ) {}

  async view(auth: AuthContext): Promise<ProductionReleasesView> {
    if (!(await this.shownIn(auth.tenantId))) {
      return { ready: false };
    }
    const releases = await this.reading(() => this.aws.current());
    return { ready: true, releases, current: releases[0] ?? null, qaLinks: this.setup?.qaLinks ?? [] };
  }

  /** How many releases wait at a gate for a decision, for the badge beside the menu entry. */
  async waiting(auth: AuthContext): Promise<{ count: number }> {
    if (!(await this.shownIn(auth.tenantId))) {
      return { count: 0 };
    }
    const releases = await this.aws.current().catch(() => []);
    return { count: releases.filter(isWaiting).length };
  }

  async history(auth: AuthContext): Promise<ProductionRelease[]> {
    await this.requireShown(auth);
    return this.reading(async () => {
      const releases = (await this.aws.allItems()).filter((item) => !isPointer(item)).map(toRelease);
      return newestFirst(releases, HISTORY_SIZE);
    });
  }

  async decide(
    auth: AuthContext,
    choice: ProductionReleaseChoice,
    releaseId: string,
    ipAddress: string | undefined,
  ): Promise<ProductionReleaseDecisionResult> {
    await this.requireShown(auth);
    const release = (await this.reading(() => this.aws.current())).find(({ id }) => id === releaseId);
    const refusal = refusalFor(release, choice);
    if (refusal || !release) {
      await this.record(auth, FAILED_ACTION, release?.id ?? releaseId, ipAddress, { decision: DECISIONS[choice], result: refusal ?? MESSAGES.noRelease });
      throw new ConflictException(refusal ?? MESSAGES.noRelease);
    }

    const [component] = release.components;
    const outcome = await this.aws.decide(choice, auth.email, component?.name ?? '').catch((error: unknown) => {
      this.logger.warn(`Deciding release ${release.id} failed: ${error instanceof Error ? error.name : 'unknown error'}`);
      return null;
    });
    if (!outcome?.accepted) {
      const message = outcome ? refusalMessage(outcome.refusal) : MESSAGES.cantDecide;
      await this.record(auth, FAILED_ACTION, release.id, ipAddress, { decision: DECISIONS[choice], result: message });
      throw outcome ? new ConflictException(message) : new ServiceUnavailableException(message);
    }

    await this.record(auth, ACTIONS[choice], release.id, ipAddress, { decision: DECISIONS[choice], result: 'succeeded' });
    this.logger.log(`${auth.email} chose ${DECISIONS[choice]} for release ${release.id}`);
    return { releaseId: release.id, decision: DECISIONS[choice], decidedBy: auth.email };
  }

  /** The test header and its token, for QA to reach a release's new versions; every read is in Activity. */
  async testToken(auth: AuthContext, ipAddress: string | undefined): Promise<ProductionReleaseTestToken> {
    await this.requireShown(auth);
    const token = await this.aws.testToken().catch((error: unknown) => {
      this.logger.warn(`Reading the test token failed: ${error instanceof Error ? error.name : 'unknown error'}`);
      return null;
    });
    if (!token || !this.setup) {
      throw new ServiceUnavailableException(MESSAGES.cantReadToken);
    }
    await this.record(auth, TOKEN_ACTION, 'test-token', ipAddress, {});
    return { header: this.setup.testHeader, token };
  }

  /** Reads from production, turning any AWS failure into a readable message and logging only its kind. */
  private async reading<T>(read: () => Promise<T>): Promise<T> {
    try {
      return await read();
    } catch (error) {
      if (error instanceof ProductionReleaseError) {
        throw new NotFoundException(error.message);
      }
      this.logger.warn(`Reading production releases failed: ${error instanceof Error ? error.name : 'unknown error'}`);
      throw new ServiceUnavailableException(MESSAGES.cantRead);
    }
  }

  private async shownIn(tenantId: string): Promise<boolean> {
    if (!this.setup) {
      return false;
    }
    const tenant = await this.db.selectFrom('tenants').select('slug').where('id', '=', tenantId).executeTakeFirst();
    return tenant?.slug === this.setup.projectSlug;
  }

  private async requireShown(auth: AuthContext): Promise<void> {
    if (!(await this.shownIn(auth.tenantId))) {
      throw new NotFoundException(MESSAGES.notSetUp);
    }
  }

  private record(
    auth: AuthContext,
    action: string,
    targetId: string | null,
    ipAddress: string | undefined,
    metadata: Record<string, string>,
  ): Promise<void> {
    return this.database.run(auth.tenantId, (trx) =>
      this.audit.record(trx, {
        tenantId: auth.tenantId,
        action,
        actor: { userId: auth.userId, email: auth.email },
        target: { type: 'production_release', id: targetId ?? 'none' },
        ipAddress,
        metadata,
      }),
    );
  }
}

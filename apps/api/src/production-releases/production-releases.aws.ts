import { DynamoDBClient, GetItemCommand, ScanCommand } from '@aws-sdk/client-dynamodb';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import type { ProductionRelease, ProductionReleaseChoice } from '@pulsegrid/shared';
import { Inject, Injectable } from '@nestjs/common';
import { assumedRoleCredentials } from '../common/assumed-role';
import { MESSAGES, ProductionReleaseError } from './production-releases-errors';
import { PRODUCTION_RELEASES_SETUP, type ProductionReleasesSetup } from './production-releases.settings';
import { currentPointerId, isInFlight, pointedReleaseId, type ReleaseItem, toRelease } from './release-records';

const SESSION_NAME = 'pulsegrid-production-releases';
const MAX_SCAN_PAGES = 20;

export interface ProductionClients {
  dynamodb: DynamoDBClient;
  lambda: LambdaClient;
  secrets: SecretsManagerClient;
}

export const PRODUCTION_CLIENTS = Symbol('PRODUCTION_CLIENTS');

/** Clients that act as the production role, assumed with PulseGrid's task role; null while it isn't set up. */
export const productionClients = (setup: ProductionReleasesSetup): ProductionClients | null => {
  if (!setup) {
    return null;
  }
  const credentials = assumedRoleCredentials(setup.roleArn, setup.region, SESSION_NAME);
  return {
    dynamodb: new DynamoDBClient({ region: setup.region, credentials }),
    lambda: new LambdaClient({ region: setup.region, credentials }),
    secrets: new SecretsManagerClient({ region: setup.region, credentials }),
  };
};

export type DecideOutcome = { accepted: true; payload: unknown } | { accepted: false; refusal: string | undefined };

const decode = (bytes: Uint8Array | undefined): unknown => {
  try {
    return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as unknown) : null;
  } catch {
    return null;
  }
};

/** The production release table and decide function: reads, and the one call that decides. */
@Injectable()
export class ProductionReleasesAws {
  constructor(
    @Inject(PRODUCTION_CLIENTS) private readonly clients: ProductionClients | null,
    @Inject(PRODUCTION_RELEASES_SETUP) private readonly setup: ProductionReleasesSetup,
  ) {}

  async item(id: string): Promise<ReleaseItem | undefined> {
    const { clients, setup } = this.ready();
    const { Item: item } = await clients.dynamodb.send(
      new GetItemCommand({ TableName: setup.table, Key: { id: { S: id } }, ConsistentRead: true }),
    );
    return item;
  }

  /** The releases in progress, at most one per component (its CURRENT#<component> pointer), oldest first. */
  async current(): Promise<ProductionRelease[]> {
    const { setup } = this.ready();
    const releases = await Promise.all(
      setup.components.map(async (component) => {
        const id = pointedReleaseId(await this.item(currentPointerId(component)));
        const item = id ? await this.item(id) : undefined;
        return item ? toRelease(item) : null;
      }),
    );
    return releases
      .filter((release): release is ProductionRelease => release !== null && isInFlight(release))
      .sort((left, right) => (left.createdAt ?? '').localeCompare(right.createdAt ?? ''));
  }

  async allItems(): Promise<ReleaseItem[]> {
    const { clients, setup } = this.ready();
    const items: ReleaseItem[] = [];
    let start: Record<string, NonNullable<ReleaseItem[string]>> | undefined;
    for (let page = 0; page < MAX_SCAN_PAGES; page += 1) {
      const output = await clients.dynamodb.send(new ScanCommand({ TableName: setup.table, ExclusiveStartKey: start }));
      items.push(...(output.Items ?? []));
      start = output.LastEvaluatedKey;
      if (!start) {
        break;
      }
    }
    return items;
  }

  async decide(decision: ProductionReleaseChoice, by: string, component: string): Promise<DecideOutcome> {
    const { clients, setup } = this.ready();
    const output = await clients.lambda.send(
      new InvokeCommand({
        FunctionName: setup.decideFunction,
        InvocationType: 'RequestResponse',
        Payload: new TextEncoder().encode(JSON.stringify({ decision, by, component })),
      }),
    );
    const payload = decode(output.Payload);
    if (output.FunctionError) {
      const message = (payload as { errorMessage?: unknown } | null)?.errorMessage;
      return { accepted: false, refusal: typeof message === 'string' ? message : undefined };
    }
    return { accepted: true, payload };
  }

  /** The token of the header that reaches a release's new versions, for QA. */
  async testToken(): Promise<string> {
    const { clients, setup } = this.ready();
    const { SecretString: token } = await clients.secrets.send(new GetSecretValueCommand({ SecretId: setup.testTokenSecret }));
    if (!token) {
      throw new ProductionReleaseError(MESSAGES.cantReadToken);
    }
    return token;
  }

  private ready(): { clients: ProductionClients; setup: NonNullable<ProductionReleasesSetup> } {
    if (!this.clients || !this.setup) {
      throw new ProductionReleaseError(MESSAGES.notSetUp);
    }
    return { clients: this.clients, setup: this.setup };
  }
}

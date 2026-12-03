import { DynamoDBClient, GetItemCommand, ScanCommand } from '@aws-sdk/client-dynamodb';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { mockClient } from 'aws-sdk-client-mock';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PRODUCTION_CLIENTS } from '../src/production-releases/production-releases.aws';
import { setExtraPermissions, signIn, startTestApp, type TestContext, user } from './support/test-app';

const fake = { region: 'eu-central-1', credentials: { accessKeyId: 'test', secretAccessKey: 'test' } };
const dynamodb = new DynamoDBClient(fake);
const lambda = new LambdaClient(fake);
const secrets = new SecretsManagerClient(fake);
const tables = mockClient(dynamodb);
const functions = mockClient(lambda);
const secretValues = mockClient(secrets);

const RELEASE_ID = 'rel-20261203-0930';
const release = (fields: Record<string, string> = {}) => ({
  id: { S: RELEASE_ID },
  status: { S: 'QA' },
  tags: { S: JSON.stringify({ backend: 'main-1a2b3c4' }) },
  requested_by: { S: 'ada@example.test' },
  created_at: { S: '1796290200' },
  gate_started_at: { S: '1796290800' },
  gate_until: { S: '1796319600' },
  ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, { S: value }])),
});

/** The backend's release in progress, through its CURRENT#backend pointer; the other components have none. */
const releaseInProgress = (item: ReturnType<typeof release> | null) => {
  tables.on(GetItemCommand).resolves({});
  tables
    .on(GetItemCommand, { Key: { id: { S: 'CURRENT#backend' } } })
    .resolves(item ? { Item: { id: { S: 'CURRENT#backend' }, release_id: { S: RELEASE_ID } } } : {});
  tables.on(GetItemCommand, { Key: { id: { S: RELEASE_ID } } }).resolves(item ? { Item: item } : {});
};

const lambdaAnswers = (payload: unknown, functionError?: string) =>
  functions.on(InvokeCommand).resolves({
    StatusCode: 200,
    FunctionError: functionError,
    Payload: new TextEncoder().encode(JSON.stringify(payload)) as never,
  });

describe('production releases', () => {
  let context: TestContext;
  let approver: string;
  let viewer: string;
  let otherProject: string;
  const http = () => request(context.app.getHttpServer());
  const decide = (decision: string, cookie = approver, extra: object = {}) =>
    http().post('/api/production-releases/decide').set('Cookie', cookie).send({ decision, releaseId: RELEASE_ID, ...extra });
  const audit = () =>
    context.owner
      .selectFrom('audit_events')
      .select(['action', 'actor_email', 'target_id', 'metadata'])
      .where('action', 'like', 'production.release.%')
      .orderBy('occurred_at')
      .execute();

  beforeAll(async () => {
    Object.assign(process.env, {
      PRODUCTION_RELEASES_ROLE_ARN: 'arn:aws:iam::860922939595:role/PulseGridProductionReleases',
      PRODUCTION_RELEASES_PROJECT: 'acme',
      PRODUCTION_RELEASES_QA_LINKS: 'backend=https://api.dreamzino.test/health',
    });
    context = await startTestApp((builder) =>
      builder.overrideProvider(PRODUCTION_CLIENTS).useValue({ dynamodb, lambda, secrets }),
    );
    approver = await signIn(context, context.acme, user('ada', 'developer'));
    viewer = await signIn(context, context.acme, user('vic', 'viewer'));
    otherProject = await signIn(context, context.globex, user('gia', 'developer'));
    await setExtraPermissions(context, context.acme, 'developer', ['production.release.decide']);
    await setExtraPermissions(context, context.globex, 'developer', ['production.release.decide']);
  });
  afterAll(() => context.close());
  afterEach(async () => {
    tables.reset();
    functions.reset();
    secretValues.reset();
    await context.owner.deleteFrom('audit_events').where('action', 'like', 'production.release.%').execute();
  });

  it('shows the release waiting for QA', async () => {
    releaseInProgress(release());
    const { body } = await http().get('/api/production-releases/current').set('Cookie', approver).expect(200);
    const expected = {
      id: RELEASE_ID,
      status: 'QA',
      components: [{ name: 'backend', tag: 'main-1a2b3c4' }],
      mode: 'qa-canary',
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
      snapshot: null,
    };
    expect(body).toEqual({
      ready: true,
      releases: [expected],
      current: expected,
      qaLinks: [{ component: 'backend', url: 'https://api.dreamzino.test/health' }],
    });
    expect((await http().get('/api/production-releases/waiting').set('Cookie', approver).expect(200)).body).toEqual({
      count: 1,
    });
  });

  it('says when no release is in progress, and leaves out ended ones', async () => {
    for (const item of [null, release({ status: 'SUCCEEDED' })]) {
      releaseInProgress(item);
      expect((await http().get('/api/production-releases/current').set('Cookie', approver).expect(200)).body).toMatchObject({
        ready: true,
        releases: [],
        current: null,
      });
      expect((await http().get('/api/production-releases/waiting').set('Cookie', approver).expect(200)).body).toEqual({
        count: 0,
      });
      tables.reset();
    }
  });

  it('lists the 20 newest releases, skipping the pointers', async () => {
    const items = Array.from({ length: 25 }, (_, index) => ({
      id: { S: `rel-${String(index).padStart(2, '0')}` },
      status: { S: 'SUCCEEDED' },
      created_at: { S: String(1796290200 + index * 3600) },
      canary_passed_by: { S: 'lead@example.test' },
    }));
    const pointers = [
      { id: { S: 'CURRENT#backend' }, release_id: { S: 'rel-24' } },
      { id: { S: 'SERVICE#dreamzino-production-player-api' }, release_id: { S: 'rel-24' } },
    ];
    tables
      .on(ScanCommand)
      .resolvesOnce({ Items: [...pointers, ...items.slice(0, 10)], LastEvaluatedKey: { id: { S: 'rel-09' } } })
      .resolves({ Items: items.slice(10) });
    const { body } = await http().get('/api/production-releases/history').set('Cookie', approver).expect(200);
    expect(body).toHaveLength(20);
    expect(body[0]).toMatchObject({ id: 'rel-24', status: 'SUCCEEDED', canaryPassedBy: 'lead@example.test' });
    expect(body.at(-1).id).toBe('rel-05');
  });

  it('approves the release as the signed-in person, whatever the body says, naming its component, and audits it', async () => {
    releaseInProgress(release());
    lambdaAnswers({ release_id: RELEASE_ID, component: 'backend', decision: 'APPROVE', by: 'ada@example.test' });

    const { body } = await decide('approve', approver, { by: 'someone-else@example.test' }).expect(201);
    expect(body).toEqual({ releaseId: RELEASE_ID, decision: 'APPROVE', decidedBy: 'ada@example.test' });

    const [call] = functions.commandCalls(InvokeCommand);
    expect(call?.args[0].input).toMatchObject({
      FunctionName: 'dreamzino-production-release-decide',
      InvocationType: 'RequestResponse',
    });
    expect(JSON.parse(new TextDecoder().decode(call?.args[0].input.Payload as Uint8Array))).toEqual({
      decision: 'approve',
      by: 'ada@example.test',
      component: 'backend',
    });
    expect(await audit()).toEqual([
      {
        action: 'production.release.approved',
        actor_email: 'ada@example.test',
        target_id: RELEASE_ID,
        metadata: { decision: 'APPROVE', result: 'succeeded' },
      },
    ]);
  });

  it('promotes a release on part of the players, and rolls one back', async () => {
    releaseInProgress(release({ status: 'CANARY' }));
    lambdaAnswers({ release_id: RELEASE_ID, decision: 'PROMOTE', by: 'ada@example.test' });
    expect((await decide('promote').expect(201)).body).toMatchObject({ decision: 'PROMOTE' });
    expect((await audit())[0]).toMatchObject({ action: 'production.release.promoted' });

    functions.reset();
    lambdaAnswers({ release_id: RELEASE_ID, decision: 'ROLLBACK', by: 'ada@example.test' });
    expect((await decide('rollback').expect(201)).body).toMatchObject({ decision: 'ROLLBACK' });
    expect((await audit())[1]).toMatchObject({ action: 'production.release.rolled_back' });
  });

  it.each([
    ['a release no longer in progress', null, 'approve', 'This release is no longer in progress.'],
    ['a promotion at the QA gate', release(), 'promote', "This release can't take that decision now. Refresh to see where it is."],
    ['an approval at the canary gate', release({ status: 'CANARY' }), 'approve', "This release can't take that decision now. Refresh to see where it is."],
    ['a decision while new versions start', release({ status: 'STARTED' }), 'rollback', "This release can't take that decision now. Refresh to see where it is."],
    [
      'a release already decided',
      release({ decision: 'ROLLBACK', decided_by: 'bo@example.test' }),
      'approve',
      'This release was already decided by bo@example.test.',
    ],
  ])('refuses %s in plain words without calling the function', async (_, item, choice, message) => {
    releaseInProgress(item);
    expect((await decide(choice).expect(409)).body).toEqual({ message });
    expect(functions.commandCalls(InvokeCommand)).toHaveLength(0);
    expect((await audit())[0]).toMatchObject({
      action: 'production.release.decision_failed',
      target_id: RELEASE_ID,
      metadata: { result: message },
    });
  });

  it("turns the function's refusal into a plain sentence", async () => {
    releaseInProgress(release());
    lambdaAnswers({ errorType: 'ReleaseRefused', errorMessage: 'release rel-20261203-0930 cannot take approve now (status SWITCH).' }, 'Unhandled');
    expect((await decide('approve').expect(409)).body).toEqual({
      message: "This release can't take that decision now. Refresh to see where it is.",
    });
  });

  it('never shows raw AWS errors', async () => {
    releaseInProgress(release());
    functions.on(InvokeCommand).rejects(Object.assign(new Error('User: arn:aws:sts::121017505984 is not authorized'), { name: 'AccessDeniedException' }));
    const { body } = await decide('approve').expect(503);
    expect(body.message).toBe(
      "PulseGrid couldn't record the decision. Try again, or use the Release production workflow in GitHub.",
    );

    tables.reset();
    tables.on(GetItemCommand).rejects(Object.assign(new Error('ResourceNotFoundException: table'), { name: 'ResourceNotFoundException' }));
    expect((await http().get('/api/production-releases/current').set('Cookie', approver).expect(503)).body).toEqual({
      message: "PulseGrid couldn't read the production release right now. Try again in a minute.",
    });
  });

  it('hands QA the test token, recording who took it, and never shows raw AWS errors', async () => {
    secretValues.on(GetSecretValueCommand, { SecretId: 'dreamzino-production/release/test-header' }).resolves({ SecretString: 'tok-123' });
    const { body, headers } = await http().get('/api/production-releases/test-token').set('Cookie', approver).expect(200);
    expect(body).toEqual({ header: 'X-Release-Test', token: 'tok-123' });
    expect(headers['cache-control']).toBe('no-store');
    expect(await audit()).toEqual([
      {
        action: 'production.release.test_token_copied',
        actor_email: 'ada@example.test',
        target_id: 'test-token',
        metadata: {},
      },
    ]);

    secretValues.reset();
    secretValues.on(GetSecretValueCommand).rejects(Object.assign(new Error('User: arn:aws:sts::121017505984 is not authorized'), { name: 'AccessDeniedException' }));
    expect((await http().get('/api/production-releases/test-token').set('Cookie', approver).expect(503)).body).toEqual({
      message: "PulseGrid couldn't read the test token. Try again in a minute, or ask DevOps for it.",
    });
  });

  it('is only for people allowed to decide, in the project that shows it', async () => {
    await http().get('/api/production-releases/current').set('Cookie', viewer).expect(403);
    await decide('approve', viewer).expect(403);
    await http().get('/api/production-releases/test-token').set('Cookie', viewer).expect(403);
    await http().get('/api/production-releases/test-token').set('Cookie', otherProject).expect(404);
    expect((await http().get('/api/production-releases/current').set('Cookie', otherProject).expect(200)).body).toEqual({
      ready: false,
    });
    await decide('approve', otherProject).expect(404);
    await decide('finish').expect(400);
    await decide('approve', approver, { releaseId: '' }).expect(400);
    expect(functions.commandCalls(InvokeCommand)).toHaveLength(0);
    expect(secretValues.commandCalls(GetSecretValueCommand)).toHaveLength(0);
  });
});

# Changelog

All notable changes to this project are documented in this file. The format is based on Keep a Changelog, and the project follows Semantic Versioning.

## [Unreleased]

## [0.46.0] - 2026-12-03

### Fixed

- Pipelines: Run pipeline offered only the first 100 branches GitHub returns, by name, so in repositories with more branches `main` was missing and could not be run. The list now reads every page (up to 1,000 branches), with the default branch first and then protected branches, and starting a run checks the chosen branch with GitHub directly instead of in the cached list (`GitClient.hasBranch`).

## [0.45.0] - 2026-12-03

### Added

- Production releases: each release shows its mode (`mode` on the release: `normal`, `qa`, `canary` or `qa-canary`; one recorded before modes reads as `qa-canary`, an unknown one as null). The website's stage strip shows only the stages the mode passes, and without the canary the switch reads "Moving everyone", on the website and in the iPhone app, where approving at the QA gate also says where players go next.

## [0.44.0] - 2026-12-03

### Added

- Production releases: at the QA gate, **Copy test token** copies the `X-Release-Test` token without showing it (`GET /production-releases/test-token`, recorded in Activity as `production.release.test_token_copied`), and the card links to where QA tests each component (`PRODUCTION_RELEASES_QA_LINKS`). New settings `PRODUCTION_RELEASES_TEST_TOKEN_SECRET` and `PRODUCTION_RELEASES_TEST_HEADER`; the production role needs `secretsmanager:GetSecretValue` on the token's secret.
- Production releases: the worker can send the push notifications at each gate once it has `PRODUCTION_RELEASES_ROLE_ARN` and `PRODUCTION_RELEASES_PROJECT`, and its role may assume the production role (docs/production-releases.md).

## [0.43.0] - 2026-12-03

### Changed

- CI runs only when started by hand (Actions → CI → Run workflow, or `gh workflow run CI --ref <branch>`), no longer on every pull request and push, to keep GitHub Actions costs down. Start it on a pull request's branch before merging: `develop` still requires its checks.
- Production releases follow the new release flow: a QA gate, where QA tests the release on production with the `X-Release-Test` header while players stay on the current version, then part of the players (30%), then everyone. The page shows every release in progress, one per component, with a stage strip and the gate's countdown, and offers only the decisions the release can take: **Approve**, **Promote to everyone**, **Reject** or **Roll back**. The API reads each component's `CURRENT#<component>` pointer (new setting `PRODUCTION_RELEASES_COMPONENTS`) instead of the `ACTIVE` marker the releases no longer write, sends the component with each decision, and returns `releases` beside `current`. Push notifications come once per gate. Decisions are audited as `production.release.approved`, `production.release.promoted` and `production.release.rolled_back`; the permission is now named **Approve, promote or roll back production releases**.
- iPhone app: the production release screen shows every release in progress with its gate countdown and the same decisions; Home, Deploys and the Live Activity follow the release that rolls back soonest.
- iPhone app: new navigation. Four tabs, Home, Services, Deploys and Access, plus Search, which finds any service, database, cache or server by name. Tap a screen's title to switch AWS account. Your picture at the top opens your profile, notifications, project and sign-out, and the More tab is gone: Environments and Costs are on Home, Failover tests and Cloud activity on Services, and Pipelines and Activity on Deploys. A notification about a service now opens that service. The app needs iOS 18 or later.
- iPhone app: a new **Home**. **Needs you** puts what's waiting on you first, most urgent at the top: a production release waiting for a decision with its countdown, database access requests, services that are down, failover tests running, and failed pipelines, each opening where you act on it. Below it: health as a ring with a tile for each kind of service, this month's costs with a chart of the services that cost most, and the latest changes.
- iPhone app: **Services** lists every service in the account at once, by kind and cluster, with problems first. Chips at the top filter by kind and show how many need attention. A service's page opens with its health, status and load, the load charts are filled and show the value under your finger, and logs, requests and database activity are tiles.
- iPhone app: **Deploys** brings releases and pipelines together. A production release waiting for you comes first with its countdown, then pipelines running now, what's deployed for each service with its stages, and what failed, filtered by All, Running or Failed. Start a pipeline from the top, and the tab refreshes while something runs. A run's jobs show as a bar of stages.
- iPhone app: database access counts down on a ring that empties as time runs out and turns orange in the last 15 minutes, with the end time beside it.
- iPhone app: **Live Activities**. A production release waiting for your decision, and your own database access, count down on the Lock Screen and in the Dynamic Island, end when they're over, and move when access is extended.
- iPhone app: **widgets**. **Health** shows the account's healthy share on the Home Screen and Lock Screen, and **Needs you** shows how many things wait on you. They show what Home last loaded and never hold your sign-in. The app is now version 2.0.0.

### Added

- iPhone app: approvers see who has database access now, with a live countdown, and access granted outside PulseGrid. They can give access, extend it or revoke it, each with a fresh authenticator code, and the list refreshes while AWS is still working on a change.
- iPhone app: start failover tests from **More → Failover tests**: one template, a group or every test, with the run order, production's extra confirmation and the name typed out, as on the website. Recent tests and group runs open live pages that refresh while they run, show each step or test in turn, and can be stopped. Past reports moved under **History**. The app is now version 1.7.0.

### Fixed

- iPhone app: a wrong authenticator code shows "That code is incorrect." instead of signing you out.
- iPhone app: tapping a notification opened the app and closed it straight away. It now opens the screen the notification is about. The app is now version 1.7.1.

## [0.42.0] - 2026-11-27

### Added

- `GET /api/database-access/mine/history`: a person's own database access requests, newest first, each with the grant it led to. Anyone can read their own; the approvers' history is unchanged.
- iPhone app: ECS, RDS and ElastiCache list their clusters first. Tap a cluster to see its services, instances or nodes with their health, and open each one from there. A service's page links back to its cluster, and lists show every resource, not just the first 100.
- iPhone app: approvers see the database access history under **Access → History**, grouped by day: who had access, for how long and why, who granted it, and how it ended.
- iPhone app: everyone else sees their own requests under **Access → History**: what they asked for and why, and whether it was declined, went unanswered, or how the access ended. The app is now version 1.6.0.

### Changed

- The iPhone app has a new design, made with native components throughout. It uses the brand's indigo, Settings-style icons for each kind of service, a health summary with a gauge, status badges with a dot, and the list's outline while loading. Access requests read as cards you can swipe to approve or decline, your own access counts down live, and releases show their stages. Pipelines, failover tests and activity show status icons, activity is grouped by day, costs show the change from last month, and More is grouped into Work, History and You. It works with large text and on small iPhones. The app is now version 1.5.0.

## [0.41.0] - 2026-11-27

### Added

- A push notification when an AWS account's costs rise sharply: from the 5th of the month, when the month is heading for at least 25% and $50 more than last month. It goes to people who can view costs, once per account a month, and names the service that rose most. A new **Costs rising sharply** switch turns it off.
- A push notification 15 minutes before your production database access ends, and again before a new end if it's extended.
- iPhone app: the **Costs rising sharply** switch under Notifications. The app is now version 1.4.0.

## [0.40.0] - 2026-11-27

### Added

- A push notification to the person who started a failover test when it finishes: a test on its own when its report is saved, and a group run once when the whole run ends, with how many tests passed, failed, stopped or didn't start. A new **Failover tests I started** switch turns it off.
- **Your account → Notifications** on the web, with the same switches as the iPhone app.
- iPhone app: **More → Cloud activity** shows what changed in the selected AWS account, searchable by person or resource, with reads on request and older pages. The new failover switch is under Notifications, and a failover notification opens the test's or run's report. The app is now version 1.3.0.

## [0.39.0] - 2026-11-27

### Added

- Push notifications when a service turns degraded (production on by default, staging off; once until it recovers, quiet for 30 minutes after), and when a pipeline you started or re-ran from PulseGrid fails. Each person chooses their notifications (`GET` and `PUT /api/account/notifications`). The worker checks health every 2 minutes and followed runs every minute.
- Migration 0048 adds notification settings and followed pipeline runs. Run `pnpm db:migrate`.
- iPhone app: **Start a pipeline** from Pipelines: pick a branch and fill in the pipeline's inputs. It follows the same rules as the web, including who may run it on which branch, and production runs are confirmed first.
- iPhone app: a load balancer's page opens its **Requests**: the last hour's count, error rate, response times, busiest paths and requests, filterable by 4xx or 5xx. A database's page opens **Top SQL** and **Database logs**. Production release gets a **History** of the last releases and how each ended.
- iPhone app: **More → Notifications** turns each kind of notification on or off, saved for every phone you're signed in on. A failed-pipeline notification opens the run, and an unhealthy-service one opens the service. The app is now version 1.2.0.

### Changed

- Starting a pipeline reads the run ID GitHub returns, when it does. Worker jobs that repeat share one helper.

## [0.38.0] - 2026-11-27

### Added

- iPhone app: an **Infrastructure** tab lists services by category with their health. A service's page shows its status and details, load charts, recent logs for ECS services, and **Force deploy** or **Reboot** for people allowed to. **Production release** moves to the top of Releases, and a notification still opens it.
- iPhone app: tap a pipeline run to see its jobs, and **Re-run** it (all jobs or only the failed ones) or **Cancel** it, for people allowed to run pipelines. **More → Environments** shows each environment's health, services, addresses and AWS accounts.
- iPhone app: **More → Costs** compares this month with last month for each AWS account, with the services that cost most, for people who can view costs. **More → Failover tests** lists past tests and group runs with their results and opens their PDF report, which can be shared. Tests still start on the website. The app is now version 1.1.0.

## [0.37.0] - 2026-11-27

### Added

- The iPhone app in `apps/ios` (SwiftUI, iOS 17.4 and later):
  - On first launch it connects to the company's own PulseGrid by address, checking it's a PulseGrid that's been set up.
  - It signs in through the browser and locks with Face ID.
  - Screens: Overview, Releases, Production releases, Database access (approve, decline or request), Pipelines, Activity, and the project switcher.
  - It registers for push notifications, and tapping one opens its screen.
  - Whenever the server can't be reached, it says to turn on the VPN.
  - It has its own icon, is signed with LavaPi's Apple team, and `apps/ios/scripts/upload-testflight.sh` uploads a build to TestFlight.
- Signing in from the iPhone app: the app opens the usual sign-in page in the system browser, which hands it a one-time code at `pulsegrid://signed-in`. The app swaps the code, with its PKCE secret, for its own token (`POST /api/auth/device/codes`, `POST /api/auth/device/token`). The API accepts that token as `Authorization: Bearer`. App sign-ins last 30 days from their last use.
- **Your account → Devices** lists phones signed in to the app, with **Sign out** (`GET` and `DELETE /api/account/devices`).
- Push notifications through Apple's push service, for database access requests and their answers, and for production releases waiting for a decision. Phones register with `PUT /api/devices/push`. They're sent when `APNS_TEAM_ID`, `APNS_KEY_ID`, `APNS_BUNDLE_ID` and `APNS_PRIVATE_KEY` are set.
- Sign-in, Google included, can return to a page on this site with `?next=`.
- Migration 0046 adds the app's sessions, sign-in codes and push devices. Run `pnpm db:migrate`.
- The push relay in `apps/push-relay`, with its Terraform in `infra/terraform/push-relay`: a small Lambda behind API Gateway that sends notifications to the iPhone app for servers without their own Apple key. Each server registers itself once (`POST /v1/installations`) and sends with its own secret (`POST /v1/notifications`), up to a daily limit. It keeps no notification text. See `docs/push-relay.md`.
- Push notifications work without an Apple key: the API and the worker send them through LavaPi's push relay (`PUSH_RELAY_URL`, default `https://push-pulsegrid.lavapi.com`, empty to turn notifications off). The server registers with the relay by itself, and keeps its relay secret encrypted. With the `APNS_*` settings, it still sends to Apple directly.
- Migration 0047 adds the server's push relay registration. Run `pnpm db:migrate`.

### Changed

- A test builds the whole worker, so a job missing a dependency fails the tests instead of a deploy.
- The Apple push code moved to the new `packages/push` package, shared by the API and the relay. The API image builds it first.

## [0.36.0] - 2026-11-26

### Added

- Database access requests: people without **Grant production database access** can ask for read-only access from **Database access** in the main menu, for 1 to 8 hours with a reason. One request can wait per person; it can be cancelled, and it expires after 24 hours unanswered.
- Approvers see waiting requests on **Settings > Database access** with a count in the menu, and approve (with their authenticator code, running the usual grant workflow) or decline with an optional reason. Every step is recorded in Activity.
- Alerts while a dashboard tab is open: a chime, a message and a browser notification for approvers on each new request, and for requesters when theirs is answered. **Turn on browser notifications** asks the browser for permission.
- Endpoints: `GET /api/database-access/mine`, `POST /api/database-access/requests`, `POST /api/database-access/requests/:id/cancel`, and for approvers `GET /api/database-access/requests`, `GET /api/database-access/requests/waiting`, `POST /api/database-access/requests/:id/approve` and `/decline`. Migration 0045 adds `database_access_requests`. Run `pnpm db:migrate`.

## [0.35.0] - 2026-11-26

### Removed

- Personal Slack notifications from 0.34.0: the Slack app connection under Integrations, the Notifications card under Your account, their endpoints, the worker's minute-by-minute check, and the GitHub pull request reads it used. Migration 0044 drops `slack_apps`, `notification_settings` and `notifications_sent` with their data. Run `pnpm db:migrate`.

## [0.34.0] - 2026-11-26

### Added

- Personal Slack notifications: a message to the author when their pull request is ready to merge or its checks failed, and to the person who started a deploy when it is ready or failed. The worker polls GitHub once a minute with ETags, so no webhook or public address is needed. Each message is sent once per commit or run and recorded in `notifications_sent` for 30 days.
- **Settings → Integrations → Slack** connects a Slack app by its bot token (checked with Slack, stored encrypted) and shows the app manifest to create it from. It has a test message and Disconnect. `GET`, `PUT` and `DELETE /api/integrations/slack` need `integrations.manage`.
- **Your account → Notifications** saves a GitHub username (checked on GitHub, unique per project) and four switches, shows whether Slack can reach you, and sends a test message: `GET` and `PUT /api/notifications/me`, `POST /api/notifications/me/test`.
- Migration 0043 adds `slack_apps`, `notification_settings` and `notifications_sent`. Run `pnpm db:migrate`.

## [0.33.0] - 2026-11-25

### Changed

- Releases follows the account switcher and shows only the selected account's releases. A link belongs to the account of its service, and the link dialog offers only that account's services. `GET /api/releases` and `/api/releases/choices` now need `account`.
- Production services can be linked too. A finished production release shows **Ready** instead of **Ready for testing**.

## [0.32.0] - 2026-11-24

### Removed

- AWS access keys: AWS accounts connect only through a role. The key form, the "Lock keys to PulseGrid" card and its outbound address lookup, the IP and AWS-service simulation context, and the key age warning are gone. Migration 0042 clears any AWS key still stored, so that account shows **Needs credentials**, and drops `cloud_accounts.credentials_updated_at`. Run `pnpm db:migrate`.

### Changed

- Messages about missing permissions and missing connections name the account's PulseGrid role instead of a key, and the message for an unconnected account is shared everywhere.

## [0.31.0] - 2026-11-24

### Added

- AWS accounts can be connected with a **role** instead of an access key: PulseGrid takes it on with its own ECS task role and the project's **External ID**, so nothing secret is stored and credentials last an hour, renewing themselves. Integrations shows the External ID and the trust policy to copy, recommends a role for new accounts, and offers **Switch to a role** on accounts that use a key, which replaces the stored key. The check takes on the role and simulates the role's own policies. CloudTrail activity in any of the role's sessions counts as PulseGrid's.
- Setting `PULSEGRID_TASK_ROLE_ARNS` lists PulseGrid's task roles for the trust policy shown. Migration 0041 records each account's connection kind; run `pnpm db:migrate`.

### Changed

- The key age warning and the "Lock keys to PulseGrid" card only show for accounts that still use a key.

## [0.30.0] - 2026-11-24

### Added

- EC2 cards show **CPU**, **Memory used** and the fullest **Disk used**, named by its path, in the combined card request. Without the CloudWatch agent they show CPU and say that memory and disk need the agent.

### Changed

- EC2 pages chart every disk the CloudWatch agent reports, one line per path, as a share of the disk, instead of only `/`. Servers whose agent reports only data disks, such as `/data`, now show them. The agent's metrics are matched on their exact dimensions, so a disk reported twice isn't counted twice.
- Cards with several nodes name the node they show, such as "Engine CPU · Node 0002", instead of "busiest node".

## [0.29.0] - 2026-11-24

### Added

- ElastiCache cards show **Engine CPU**, **Memory used** and **Evictions**, from the busiest node when there are several. ECS service cards show **CPU** and **Memory used** out of what their tasks reserve.

### Changed

- Resource cards get their load in one request per page instead of one per card: `GET /api/resources/card-load?ids=…` reads only the charts the cards show, for up to 100 resources, with one CloudWatch read per account and region, kept for a minute so refreshes and other viewers cost no extra read.
- An ElastiCache eviction now counts as a warning, on the card and on the cache's load chart.

## [0.28.0] - 2026-11-20

### Added

- Database instances in a cluster show a **Writer** or **Reader** badge on their card and their page, and **Role** in their details. The role comes from the cluster's member list on every sync, so a failover shows after the next one. Cluster cards name the **Writer**.
- RDS instance cards show their latest **CPU**, **Connections** (out of the instance's limit) and memory (**Working memory** for Aurora), with bars that turn amber at the same warning levels as the instance page. They read the same load as the page and refresh every minute while visible.

### Changed

- Aurora cluster members' cards no longer show the placeholder "Storage GB 1" or a per-instance Multi-AZ; standalone databases keep both.

## [0.27.1] - 2026-11-20

### Fixed

- Aurora instances no longer look nearly out of memory. Aurora sets its data cache aside at startup (`shared_buffers` for PostgreSQL, `innodb_buffer_pool_size` for MySQL) and never counts it as freeable, so total minus FreeableMemory always looked about 90% full. Their page now shows **Working memory**, the memory outside the cache, with a note on the cache size and a **Data cache** capacity fact; it shows **Free memory** when the cache size can't be worked out. The cache size comes from the instance's parameter group, read in the same pass as `max_connections`, as an estimate when it's AWS's default formula. Other RDS engines are unchanged.

## [0.27.0] - 2026-11-19

### Removed

- AWS security alerts: the SNS webhook `/api/webhooks/aws-security`, the Security alerts pages and menu count, the 10-minute Security Hub check, and the Slack integration, which only posted alerts. Migration 0040 deletes their tables and data and takes the alert permissions off every role. The settings `SECURITY_ALERTS_PROJECT`, `SECURITY_ALERTS_TOPIC_ARNS`, `SECURITY_ALERTS_ACCOUNT_NAMES`, `SECURITY_ALERTS_POLL_ROLE_ARN`, `SECURITY_ALERTS_POLL_REGIONS` and `SECURITY_ALERTS_POLL_MINUTES` are no longer read. Run `pnpm db:migrate`.

## [0.26.0] - 2026-11-18

### Added

- Production releases page: shows the release in progress, its components and tags, and while it holds, a countdown to the automatic rollback with **Finish release** and **Roll back** buttons that confirm first. It refreshes every 10 seconds until the release ends, lists the last 20 releases, and puts a dot in the menu while a release waits. Decisions invoke the release's decide function as the signed-in person, refuse in plain words when the release isn't waiting, and are recorded in Activity.
- Permission **Finish or roll back production releases**, given to no role by default.
- Settings `PRODUCTION_RELEASES_ROLE_ARN`, `PRODUCTION_RELEASES_PROJECT`, `PRODUCTION_RELEASES_REGION`, `PRODUCTION_RELEASES_TABLE` and `PRODUCTION_RELEASES_DECIDE_FUNCTION`. PulseGrid assumes the production role with its API task role; no access key.

## [0.25.1] - 2026-11-16

### Changed

- The Security alerts list and each alert's page refresh themselves every 30 seconds while open, so new alerts and changes from the Security Hub check show without reloading.

## [0.25.0] - 2026-11-16

### Added

- Security Hub check: every 10 minutes, the worker reads Security Hub in the Audit account through a read-only role, storing GuardDuty findings and failed critical checks that push missed, and updating open alerts whose check now passes or whose finding was archived or downgraded. Updates never notify. Settings `SECURITY_ALERTS_POLL_ROLE_ARN`, `SECURITY_ALERTS_POLL_REGIONS` and `SECURITY_ALERTS_POLL_MINUTES`; the check is off without a role.

## [0.24.1] - 2026-11-16

### Fixed

- The account switcher no longer shows on pages it doesn't affect: Security alerts (which shows "Across your AWS organization" instead), Your account, and the Dashboard tab of Activity. It stays on Activity's AWS tab, which shows the selected account's AWS events.

## [0.24.0] - 2026-11-16

### Added

- Security alerts: AWS pushes GuardDuty findings, failed Security Hub checks and root activity to `POST /api/webhooks/aws-security` through SNS. PulseGrid verifies each message (signature, topic allowlist, age), stores one alert per finding or event, and updates a finding when AWS sends it again.
- A Security alerts page with filters, an alert page with the raw event and a New, Acknowledged and Resolved workflow that records who changed it, and a count of new critical and high alerts in the menu.
- Slack under Integrations: new critical and high alerts are posted once to a channel.
- Settings `SECURITY_ALERTS_PROJECT`, `SECURITY_ALERTS_TOPIC_ARNS` and `SECURITY_ALERTS_ACCOUNT_NAMES`, and permissions to view and to acknowledge and resolve security alerts, given to the Admin role. Run `pnpm db:migrate`.

## [0.23.0] - 2026-11-16

### Added

- Account cards on Integrations show how old each key is, and ask to rotate keys from 90 days. Keys set before this release are dated from their last replacement, or when the account was added.
- The AWS page on Integrations shows the address PulseGrid calls AWS from, to lock keys to it. The docs give the IAM statement.

### Changed

- The key check simulates calls from PulseGrid's own address, so a key locked to PulseGrid no longer shows its permissions as missing.

## [0.22.0] - 2026-11-13

### Added

- Display names for ECS clusters and services, EC2 servers, and RDS clusters and instances: **Rename** on the resource's page shows, for example, **Frontend** in place of `jack-mike-one` across lists, search, the map, Overview, Environments, Releases, failover test reports and Activity, with the AWS name beside it. Names live only in PulseGrid, follow the ARN, apply to older entries too, and need **Manage environments**.

## [0.21.0] - 2026-11-13

### Added

- Database access grants have a step-by-step connect guide: click the person's name or **How to connect**. It covers installing the AWS CLI and Session Manager plugin, the `~/.aws/config` profile, signing in, the tunnel, the token and the DBeaver or Navicat settings, with a copy button on every command and value. **Copy for Slack**, **Copy as text** and **Share…** send it to the person. New optional settings `DB_ACCESS_SSO_REGION` and `DB_ACCESS_PROFILE`.

## [0.20.1] - 2026-11-13

### Added

- Terraform: `database_access_settings` passes the `DB_ACCESS_*` settings to the API and worker in both stacks. Only keys starting with `DB_ACCESS_` are accepted.

## [0.20.0] - 2026-11-13

### Added

- `existing-stack`: `origin_header` (`secret_id`, optional `name`, default `X-Origin-Auth`) makes both listener rules require a header that a CDN in front of the load balancer sets on every request. The value is read from a Secrets Manager secret when Terraform runs: one value, or `old,new` during a rotation; `NA` means no check. Each rule refuses to exceed the load balancer's five condition values (host, path, `allowed_cidrs`, header values).
- Time-limited, read-only access to the production database from **Settings > Database access**. Enter a person's IAM Identity Center user name, 1 to 8 hours and a reason; PulseGrid starts the grant workflow in the Production account with that account's key and follows the run. Extend runs it again with a new end time; Revoke runs the revoke workflow. Access ends on its own through AWS's own schedule, with a PulseGrid job at the end time as well. A reconcile every 5 minutes shows access granted outside PulseGrid and marks ended grants expired. Workflow errors become readable messages, and the page shows copyable connect steps for the Session Manager tunnel and IAM token.
- A production-only **Grant production database access** permission. Granting, extending and revoking ask for a fresh authenticator code.

## [0.19.0] - 2026-11-11

### Added

- Load balancer pages have a Request log tab: every HTTP request from the load balancer's access logs in S3, with filters by time, host, path, status, service, response time and user agent, newest first. A summary shows requests, 5xx rate, p50/p95/p99 response time, the busiest paths and hosts, and requests with no target. A TLS connections view reads the connection logs. Only the files overlapping the range are read, streamed and never stored. When a log bucket in another account hasn't granted access, the tab shows the exact ARN to grant.
- Database pages have a Query activity tab: Top SQL from Performance Insights for each instance, the PostgreSQL log from CloudWatch Logs filtered by severity and text, and slow queries once `log_min_duration_statement` is set.
- A **See query strings and values in logs** permission, which Admins have. Without it, paths lose their query string and values in statements are replaced with `?`.

### Changed

- **View service logs** is now **View logs**, and also covers the Request log and Query activity.
- The AWS policy adds `elasticloadbalancing:DescribeLoadBalancerAttributes`, `pi:DescribeDimensionKeys`, `pi:GetResourceMetrics`, and `s3:ListBucket` and `s3:GetObject` limited to `*-alb-logs-*` buckets.

## [0.18.0] - 2026-11-11

### Added

- Failover test reports download as a PDF table, generated by PulseGrid: one row per test with what was done, the result and why, start, end and duration, how long the environment took to be healthy again, and servers started again, followed by anything that needs attention. Times follow the UTC or local time switch.
- After a test that stops EC2 servers ends failed or stopped, PulseGrid starts the servers it targeted again, retrying while they stop, and lists each start in the report.

### Changed

- Group runs and Run all go strictly one test at a time. The next test starts only after the previous one ended and the environment is healthy: ECS services at their desired count with one deployment, every load balancer target healthy, databases and caches with their nodes available, and stop alarms OK. If it isn't healthy within 30 minutes, the run stops and says why. The choice of tests at a time is gone.
- Tests whose targets aren't ready, such as a cache that isn't available or stopping one ECS task when the service has fewer than 2 running, are skipped with the reason instead of failing.
- Only one failover test runs at a time in an environment, across people, runs and single tests, including experiments started outside PulseGrid. Production runs need an extra confirmation and don't start while anything else runs there.
- The AWS policy drops `servicequotas:ListServiceQuotas` and adds `cloudwatch:DescribeAlarms` and `ec2:StartInstances`.
- Production is marked by a thin red line on the top bar and a red outline on the account switcher, instead of a full-width red banner. Dialogs that change production, such as force deploy, reboot, secret changes, failover tests and production pipelines, show a red Production box, and resource actions and secret changes ask for the resource's name before confirming.

### Fixed

- The top bar and sidebar stay in place when scrolling on production accounts, instead of leaving a gap above the top bar.

## [0.17.0] - 2026-11-11

### Added

- Group runs and Run all never overlap tests on the same resource. A test waits for the other to finish and for the resource to recover in AWS, and tests waiting for a resource that doesn't recover within 30 minutes are cancelled. Zone-wide tests run last, one at a time, alone. The run dialog shows the order, and the run report says why each test is waiting.

### Changed

- Blue/green cards and Releases say live traffic where ECS says production traffic, so it isn't mistaken for the production environment, and "1 of 1 task running" reads correctly.

## [0.16.1] - 2026-11-11

### Fixed

- Overview and resource lists no longer fail to load while a cloud action is in progress or recently finished. A test now catches server pages that call code meant only for the browser.
- Test history and its CSV export show only the account selected in the top bar, so staging and production history no longer mix.

## [0.16.0] - 2026-11-11

### Added

- ECS services that use native blue/green, canary or linear deployments show a deployment card with the stages, lifecycle hooks, blue and green revisions, traffic shares, and how it ended. Releases is ready for testing once green serves test traffic, and adds a Live stage for when production is on green and the bake time is over. The PulseGrid policy includes `ecs:ListServiceDeployments`, `ecs:DescribeServiceDeployments` and `ecs:DescribeServiceRevisions`.
- Group runs and Run all go in waves within AWS's limit on experiments running at once. The run dialog reads the account's quota and what's running, and asks how many tests to run at a time; the rest wait and start as earlier ones end. Stop all cancels waiting tests. Each group remembers its last choice, and reports and history show waiting and cancelled tests.
- Test history links back to Failover tests.
- The PulseGrid policy includes `servicequotas:ListServiceQuotas`.

### Fixed

- Running more tests than AWS allows at once no longer fails the extra ones with "This account is already running as many experiments as AWS allows".

## [0.15.0] - 2026-11-11

### Added

- Connections show as used out of the limit, such as 40 / 410. For RDS the limit is `max_connections` from the parameter group, worked out from the instance memory when it's the AWS default. For ElastiCache it's 65,000 per node. The PulseGrid policy includes `rds:DescribeDBParameters`.
- Load shows memory and storage as used out of total, such as 2.5 GB / 24 GB, and CPU against the number of vCPUs, for RDS instances and ElastiCache caches.
- ECS services and EC2 servers have a Load section. ECS shows CPU and memory against what its tasks reserve. EC2 shows CPU, its vCPUs, memory and disks, and memory and root disk use when the CloudWatch agent sends them.
- The PulseGrid policy includes `ec2:DescribeInstanceTypes` and `ec2:DescribeVolumes`, for those totals.
- `docs/connect-aws-account.md` lists the full PulseGrid IAM policy and what each action is for, and a test keeps it matching the policy the app shows.

## [0.14.0] - 2026-11-11

### Added

- Failover tests keep a report when they end, including tests started outside PulseGrid. A group run or Run all has one report for the whole run, with the overall result, every test's result and reason, one shared timeline and the Load charts of every database and cache the tests hit. Reports can be saved as PDF.
- **Test history** lists every report in the project, with a group run as one entry, filters for environment, test or group, result and dates, and CSV export. Reports are kept until someone with Manage environments deletes them.
- Load charts can show a fixed time window, used by reports.

### Changed

- Fault experiments are now called failover tests everywhere people see them, and their pages moved to `/failover-tests`. Old links redirect. Permission keys and audit actions are unchanged, so roles keep their permissions.

## [0.13.0] - 2026-11-10

### Changed

- Production is no longer read-only for everyone. Running pipelines, cloud actions, fault experiments and app secrets each have a staging and a production permission in **Roles**, and the environment's Production flag decides which applies. Existing roles keep their staging permissions and get no production ones. The super admin has every permission, production included.
- Every AWS account uses one PulseGrid IAM policy that covers everything PulseGrid can read and do, replacing the read-only and extended policies. Testing a key lists any policy actions it lacks.
- **Run pipelines**, **Read app secrets** and **Write app secrets** are now named **Run staging pipelines**, **Read staging app secrets** and **Write staging app secrets**. **View service logs** moved to the Workspace group.

## [0.12.0] - 2026-11-10

### Added

- Fault experiment templates can be put into named groups. **Run group** starts every template in a group at the same time, and **Run all** starts every template in the account, each after typing the name to confirm. Each run has a live page with every experiment's state, the reason any didn't start, and **Stop all**.

## [0.11.0] - 2026-11-10

### Added

- An **Experiments** page lists the AWS FIS experiment templates and recent experiments of the selected account. People with the new **Run staging fault experiments** permission can start and stop them outside production, after typing the template's name. Each experiment has a live page with its steps, stop alarms, who started it and the Load charts of the databases and caches it picked.
- The read-only AWS policy can list and read FIS templates and experiments, and the extended policy can start and stop them.
- The confirm dialog can ask people to type a name before confirming.

## [0.10.0] - 2026-11-10

### Added

- RDS databases, Aurora clusters and ElastiCache caches show their load from CloudWatch, with charts for the last hour, 6 hours, 24 hours or 7 days, their capacity, and a mark when they're near a limit.
- The read-only AWS policy includes `cloudwatch:GetMetricData`.

### Fixed

- A resource page no longer fails to load when its account has no access key, such as with demo data.
- Overview names the resource of the latest cloud action again.

## [0.9.0] - 2026-11-10

### Added

- `pnpm db:demo` fills an empty project with made-up accounts, resources, environments and costs for trying the app and taking screenshots.
- A NOTICE file naming Lavapi as the copyright holder.
- Environments have a production setting that only the super admin can change. Existing environments are set from their names when you migrate.

### Changed

- The README is written for people deciding whether to install PulseGrid, with screenshots. Developer details moved to CONTRIBUTING.md.
- Docker images are published as `ghcr.io/lavapi/pulsegrid-api` and `-web`, and the Terraform `image_repository` default points there. Versions up to 0.8.0 stay under the `dashops` names; see Upgrade in docs/install-aws.md.
- Production protection follows each environment's production setting instead of its name, so renaming an environment no longer changes what's allowed in it.
- Only the super admin can remove a production environment or move an account out of one.
- Linking a pipeline to an environment needs **Manage environments** instead of **Manage pipeline apps**.
- A workflow whose name contains a production word stays production, whatever environment it's linked to.

### Fixed

- The infrastructure map no longer warns about a mismatch between the server and the browser when it first loads.

### Security

- Updated zod to 4, NestJS to 11.2.9 (with multer 2.5.0) and vitest to 4, which clears every known advisory in the dependencies.
- Wrong two-factor codes have their own count, which a correct password no longer resets, and failures are counted atomically.
- Authenticator codes and backup codes can't be reused by sending them in parallel.
- Backup codes are hashed with a key derived from `TOKEN_ENCRYPTION_KEY`. Codes saved earlier keep working until used.
- Turning on two-factor signs out other sessions.
- The two-factor challenge and the Google sign-in state are kept in HttpOnly cookies instead of the URL, so a sign-in can only be finished in the browser that started it.
- Requests that change something are refused when a browser sends them from another site.
- Rate limits are stored in Redis, shared by every API instance.
- The web app sends a content security policy and refuses to be shown in a frame, and no longer names its framework in a header.
- Opening service logs is recorded by the server rather than on the browser's say-so, and a log read covers at most 24 hours.
- Stored secrets are decrypted only with full-length integrity tags.
- Docker builds leave out every `.env` file, Terraform variables and state, CI runs with read-only repository access, and GitHub Actions are pinned to exact commits.
- Local Postgres and Redis from Docker Compose only listen on this machine.
- The Terraform runtime secret can be restored for 7 days after it's deleted.
- Adding a cloud account checks that its environment belongs to the same project.
- The database functions that rename and delete a project only act on the project of the current request.

## [0.8.0] - 2026-11-09

### Added

- The project is licensed under Apache-2.0, with a security policy, contributing guide, code of conduct, and issue and pull request templates.

### Changed

- The app is now called PulseGrid, and the code packages are `@pulsegrid/*`. New authenticator entries are labelled PulseGrid. Docker images, Terraform resource names, database users and Redis keys keep their current names, so existing installs aren't affected.

## [0.7.0] - 2026-11-09

### Added

- Settings > Project for the super admin, to rename the open project or delete it with everything in it after typing its name. The only remaining project can't be deleted. Run the migration first.

## [0.6.0] - 2026-11-09

### Changed

- People are one pool for the whole install, and each project has its own members with a role per project. Someone who isn't assigned to a project can't reach it. The super admin is one person for the whole install, can see every project and is seated in each as Admin. Sessions now belong to the person, with the open project kept on the session. Run the migration: everyone keeps their current workspace and role, and the first workspace's owner becomes super admin.
- Removing someone from Team only takes them out of that project; they keep their sign-in.

### Added

- Projects: a switcher at the top left of the sidebar lists your projects, and the super admin can create new ones. Each project has its own cloud accounts, integrations, environments, pipelines, roles, members and Activity.
- Settings > People for the super admin to add people to the pool, remove them, and hand over the super admin role. Settings > Team is now Members, where the super admin assigns people from the pool and chooses their role in that project.
- A page for people who aren't in any project yet.
- The selected cloud account is remembered per project.

## [0.5.0] - 2026-11-09

### Added

- Quick links on Overview for the selected account's environment, with apps and Grafana in separate groups and their own icons, also on the environment page.
- Editing environment domains. Run the migration so the app can update them.

## [0.4.0] - 2026-11-09

### Added

- Cluster-mode Redis or Valkey (`REDIS_CLUSTER=true`), such as an ElastiCache cluster shared with other applications: the API and worker connect through its configuration endpoint, and every key, BullMQ queues included, carries the `{dashops}` hash tag (`REDIS_KEY_PREFIX`), so multi-key commands stay in one slot and the keys stay apart from other applications. `existing-stack` detects a cluster-mode cache, uses its configuration endpoint and database 0, and sets `REDIS_CLUSTER`.

## [0.3.0] - 2026-11-09

### Removed

- Set temporary password on the Team page and its API route. Removing a person and adding them again is now how they get back in.
- The events queue and its Terraform module. EC2 reboots started outside the dashboard, and the names of people who start outside work, are no longer shown.

### Added

- The app version at the bottom of the sidebar, read from the web app's package when it's built.
- App and Grafana domains for each environment under Manage environments, shown as links on the environment's page and on releases that are ready for testing.
- A Releases page following each change from build and test through its ECS rollout to ready for testing, with a Link a service option to connect a pipeline to its ECS service.
- A Costs page showing this month and last month per service for each cloud account, from AWS Cost Explorer every 6 hours, behind a new View costs permission that Admins have by default. Keys need `ce:GetCostAndUsage`.
- Tag filters and an Edit option for cloud accounts, to include or exclude resources by tag.
- Logs on ECS services from CloudWatch, with time ranges, search and live follow, behind a new View service logs permission.

### Changed

- Roles are now created by the super admin with their own permissions, replacing the fixed roles and per-person permissions. Existing people keep their access, and per-person ticks become custom roles when you run the migration.
- Any person can be made super admin, not only Admins.
- Two-factor authentication is required for everyone at first sign-in and can no longer be turned off. The separate two-factor checks on secrets and logs are gone.
- Times can switch between UTC and local time from the top bar, and show the other zone on hover.
- Developers can now see Activity, manage pipeline apps and link pipelines to environments, like Admins.
- Activity replaces the Audit log, with filters for person, account, type and date, readable details, and recent activity on each resource.
- Switching accounts responds immediately. Pipeline data loads separately, using the last known data while it refreshes in the background.
- The Overview page is now a system health dashboard for the selected account, with problems, running pipelines, recent failures and work in progress.
- Secrets: view and edit a whole JSON secret, edit a key's name and value together, see JSON indented, and use a larger JSON editor that refuses broken JSON. Numbers and true or false values keep their type.
- Background sync now runs every 2 minutes instead of every 5.

## [0.2.0] - 2026-11-06

### Added

- Secrets Manager under Infrastructure, with read and write permissions set by the super admin. Values are read on demand, never stored, and only available outside production with two-factor authentication.
- Install on AWS with Terraform, on a new stack or on an existing database, cache and load balancer, using published images.
- Events queue for AWS accounts, which shows outside EC2 reboots and the name of the person who started outside work.
- Terraform module that forwards AWS changes to a queue for the dashboard.
- Resource cards with live progress on the ECS, RDS, ElastiCache and EC2 pages, and detection of work started outside the dashboard.
- Live progress for cloud actions, recorded by the background worker, and a reboot action for staging ElastiCache clusters.
- Environment badges in the account switcher, and a production banner while a production account is selected.
- Cloud actions: force deploy a service, reboot a staging database and reboot a server, with permissions the super admin sets for each person.
- Add user on the Team page: the super admin enters a first name, last name, email and role, and gets a temporary password to send.
- Temporary passwords set by the super admin, which expire after 24 hours, turn off two-factor and must be replaced at the next sign-in.
- Show and hide on every password field, and confirm password wherever a new password is set.
- First-run setup wizard with a one-time code that is replaced if it gets lost, workspace owners with ownership transfer, and default Staging and Production environments.
- Email and password sign-in, Google sign-in and two-factor authentication.
- Git integrations under Settings: connect GitHub with an encrypted token for each organization, with a provider layer ready for GitLab and Bitbucket.
- AWS integrations under Settings: add, test, replace and remove an access key for each account, with encrypted storage and a read-only IAM policy to copy.
- Live sync progress with per-account status, and page-specific skeleton loaders.
- Infrastructure map showing resources by VPC and subnet, with health and connections from load balancer targets and security group rules.

### Added

- Logs on ECS services from CloudWatch, with time ranges, search and live follow, behind a new View service logs permission.

### Changed

- Roles are now created by the super admin with their own permissions, replacing the fixed roles and per-person permissions. Existing people keep their access, and per-person ticks become custom roles when you run the migration.
- Any person can be made super admin, not only Admins.
- Two-factor authentication is required for everyone at first sign-in and can no longer be turned off. The separate two-factor checks on secrets and logs are gone.
- Times can switch between UTC and local time from the top bar, and show the other zone on hover.
- Activity replaces the Audit log, with filters for person, account, type and date, readable details, and recent activity on each resource.
- Switching accounts responds immediately. Pipeline data loads separately, using the last known data while it refreshes in the background.
- The account switcher lists the selected account first.
- Production is read-only: force deploys, reboots and pipeline run, re-run and cancel only work outside production, for everyone, and typed confirmations are gone.
- Only the super admin can add, remove or change people.
- Public sign-up, invitations, email verification, forgot password and email sending are removed. A super admin who loses access has to reinstall the app.
- Pipeline pages moved under apps, and environment pages only show pipelines that belong to an app.
- Cloud support now runs through a provider layer, with AWS as the first provider, ready for GCP and Azure.
- Everyone in a workspace now sees all connected AWS accounts.
- Production pipeline actions now need only the Admin role and the typed confirmation.

### Removed

- Sign-in through AWS IAM Identity Center, group role mappings, `pnpm tenant:create` and the local identity provider.
- The `GITHUB_TOKEN`, `GITHUB_ORGS` and `GITHUB_TENANT` settings.
- Connect AWS, My AWS access, per-person AWS permissions and background role access.

## [0.1.0] - 2026-11-05

### Added

- Logs on ECS services from CloudWatch, with time ranges, search and live follow, behind a new View service logs permission.

### Changed

- Roles are now created by the super admin with their own permissions, replacing the fixed roles and per-person permissions. Existing people keep their access, and per-person ticks become custom roles when you run the migration.
- Any person can be made super admin, not only Admins.
- Two-factor authentication is required for everyone at first sign-in and can no longer be turned off. The separate two-factor checks on secrets and logs are gone.
- Times can switch between UTC and local time from the top bar, and show the other zone on hover.
- Activity replaces the Audit log, with filters for person, account, type and date, readable details, and recent activity on each resource.
- Switching accounts responds immediately. Pipeline data loads separately, using the last known data while it refreshes in the background.
- Redesigned the web app with a new design system, dark and light themes, a collapsible sidebar and consistent components.

### Added

- Average deployment time per environment on app cards and app pages.
- Apps on the Pipelines page: admins create an app from a name and a repository, and each app's card opens its pipelines.
- The Pipelines page follows the account switcher, showing the selected environment's pipelines and shared checks.
- Environment rules based on the branch are read from workflow files, and production protection is applied to each run.
- Command search, sortable and filterable tables, loading states, toasts and confirmation dialogs.
- Themed dropdowns with keyboard support, replacing browser menus.
- Run, re-run and cancel pipelines, with role checks, production confirmation and an audit trail.
- Production pipeline actions now also need write access to the Production AWS account.
- GitHub Actions pipelines with live run status, history, job and step progress, and environment links.
- Multi-tenant data model with Postgres row-level security.
- Sign-in through AWS IAM Identity Center over SAML 2.0.
- Viewer, Developer and Admin roles mapped from Identity Center groups.
- Append-only audit log.
- Web app with sign-in, workspace overview, access settings and audit log pages.
- Local identity provider for development and tests.
- Terraform, container images and CI.
- AWS account connection through a read-only cross-account role.
- Background sync of ECS, RDS, ElastiCache, S3, EC2 and network resources.
- Infrastructure pages with filters, search and resource details.
- Connect AWS through Identity Center.
- Access levels per account and service, worked out from each person's real AWS permissions.
- Encrypted storage for AWS tokens.
- Environments grouped from AWS accounts, with health summaries and resource views.
- Environment comparison showing missing resources and configuration differences.
- Infrastructure organized by AWS service, with service icons, health and tailored detail pages.
- Account switcher that scopes the workspace to one AWS account, with an empty state when there are none.
- ECS launch type from capacity providers, plus task definition, platform version and deployment state.

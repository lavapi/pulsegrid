# Production releases

A production release passes two gates before it reaches every player:

1. **QA.** The new versions start beside the live ones and pass their smoke tests, but players stay on the current versions. QA tests the new ones on production through the `X-Release-Test` header, then someone **approves** it or **rejects** it. Not approved within 8 hours, it rolls back by itself and no player ever sees it.
2. **Part of the players.** After approval, a share of the players (30%) moves to the new versions and stays there until someone **promotes** it to everyone or **rolls it back**. Not promoted within 8 hours, or a 5xx alarm, rolls it back by itself.

After the promotion every player moves, and the release bakes for a few minutes, in which it can still be rolled back. Each component (backend, frontend, back office) ships as its own release, so several can be in progress at once.

**Production releases** in PulseGrid shows the releases in progress and lets a person take these decisions, the same as running the Release production workflow in GitHub with `approve`, `promote` or `rollback`.

## The page

- **The releases in progress,** one card each: the component and its version, the status, the stage strip (QA → Part of the players → Everyone → Live), who requested it and when, and who approved or promoted it. At a gate, a banner says what it waits for and counts down to the automatic rollback. At the QA gate it explains how to test with the header; PulseGrid never shows the token.
- **Approve**, **Promote to everyone**, and **Reject** or **Roll back:** only the decisions the release can take now are offered, each asking for confirmation and naming the release and its versions. The release acts on a decision within about a minute. The page checks every 10 seconds while a release is in progress.
- **Recent releases:** the last 20, with their result and who approved, promoted or rolled them back.
- **The menu:** a red dot beside the entry while a release waits at a gate. Slack reminders come from the release itself; PulseGrid sends a push notification once per gate.

The person deciding is always the one signed in; their email is passed to the release as the decider. Every attempt, including refused ones, is recorded in Activity with the release, the decision and its result.

## Testing a release on production

While a release waits for QA, a request carrying the header `X-Release-Test: <token>` reaches the new versions; without it, the current ones. At the QA gate the card has **Copy test token**, which copies the token without showing it (each copy is recorded in Activity), and one-click links to where each component is tested. Add the header with the token in your browser with an extension such as ModHeader, for the site, its API and the back office, so the site's own calls reach the new API too, then open the links. Turn the extension off to see the current version again. Use test accounts.

## Who can use it

The page and every decision need **Approve, promote or roll back production releases**. No role has it by default; add it under **Settings → Roles**.

## Settings

Set these on the API:

| Variable | Meaning |
| --- | --- |
| `PRODUCTION_RELEASES_ROLE_ARN` | The role in the production account PulseGrid assumes. Without it, the page says it isn't set up. |
| `PRODUCTION_RELEASES_PROJECT` | The slug of the project that shows the page. |
| `PRODUCTION_RELEASES_REGION` | Default `eu-central-1`. |
| `PRODUCTION_RELEASES_TABLE` | Default `dreamzino-production-releases`. |
| `PRODUCTION_RELEASES_DECIDE_FUNCTION` | Default `dreamzino-production-release-decide`. |
| `PRODUCTION_RELEASES_COMPONENTS` | The components that ship as their own release, comma-separated. Default `backend,frontend-next,backoffice`. |
| `PRODUCTION_RELEASES_QA_LINKS` | Where QA opens each component's new version, as `component=https://…` pairs, comma-separated, e.g. `frontend-next=https://dreamzino24.com,backoffice=https://production-dashboard.drmback.com`. Empty shows no links. |
| `PRODUCTION_RELEASES_TEST_TOKEN_SECRET` | The secret holding the test header's token. Default `dreamzino-production/release/test-header`. |
| `PRODUCTION_RELEASES_TEST_HEADER` | The test header's name. Default `X-Release-Test`. |

The worker sends the push notifications at each gate: give it `PRODUCTION_RELEASES_ROLE_ARN` and `PRODUCTION_RELEASES_PROJECT` too, and let its role assume the production role.

## Access

PulseGrid stores nothing secret for this. Its API task role may only assume the production role, which needs:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadReleases",
      "Effect": "Allow",
      "Action": ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:Scan"],
      "Resource": "arn:aws:dynamodb:eu-central-1:<production account>:table/dreamzino-production-releases"
    },
    {
      "Sid": "Decide",
      "Effect": "Allow",
      "Action": "lambda:InvokeFunction",
      "Resource": "arn:aws:lambda:eu-central-1:<production account>:function:dreamzino-production-release-decide"
    },
    {
      "Sid": "ReadTestHeaderToken",
      "Effect": "Allow",
      "Action": "secretsmanager:GetSecretValue",
      "Resource": "arn:aws:secretsmanager:eu-central-1:<production account>:secret:dreamzino-production/release/test-header-*"
    }
  ]
}
```

If the table is encrypted with a customer-managed KMS key, add `kms:Decrypt` on that key. The trust policy names PulseGrid's API and worker task roles as principals, with `sts:AssumeRole`.

## When a decision is refused

PulseGrid checks the release before deciding, and the decide function checks again. Refusals are shown in plain words:

- This release is no longer in progress.
- This release can't take that decision now (for example, promoting before QA approved it).
- This release was already decided by someone.

If production can't be reached, the page asks to try again, or to use the Release production workflow in GitHub.

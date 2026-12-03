import type { ProductionRelease, ProductionReleaseMode, ProductionReleaseQaLink } from '@pulsegrid/shared';
import { Check, Rocket } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Time } from '@/components/ui/time';
import { decisionText, isWaiting, releaseMode, releaseStage, releaseStages, releaseStatus } from '@/lib/production-releases';
import { DecisionButtons } from './decision-buttons';
import { GateCountdown } from './gate-countdown';
import { QaPanel } from './qa-panel';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[160px_1fr]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/** The stages the release's mode passes: done steps ticked, the current one highlighted. */
function StageStrip({ status, mode }: { status: string; mode: ProductionReleaseMode | null }) {
  const current = releaseStage(status, mode);
  const stages = releaseStages(mode);
  if (current === null) return null;
  return (
    <ol className="flex flex-wrap items-center gap-2 px-5 pt-4 text-xs" aria-label="Release stages">
      {stages.map((stage, index) => {
        const done = index < current || (index === current && status === 'SUCCEEDED');
        const here = index === current && !done;
        return (
          <li key={stage} className="flex items-center gap-2" aria-current={here ? 'step' : undefined}>
            <span
              className={`flex items-center gap-1 rounded-full border px-2.5 py-1 ${
                here ? 'border-primary bg-primary/10 font-semibold' : done ? 'text-muted-foreground' : 'text-muted-foreground/60'
              }`}
            >
              {done && <Check className="size-3" aria-hidden />}
              {stage}
            </span>
            {index < stages.length - 1 && <span className="text-muted-foreground/60">→</span>}
          </li>
        );
      })}
    </ol>
  );
}

const GATE_TEXT = {
  qa: {
    title: 'Ready for QA: players are still on the current version',
    help: 'Test it on production with the test header: copy the token, add it in your browser, then open the links.',
  },
  canary: {
    title: 'Live for part of the players',
    help: 'Watch errors and feedback; promote it to every player, or roll it back.',
  },
} as const;

function ReleaseCard({ release, qaLinks }: { release: ProductionRelease; qaLinks: ProductionReleaseQaLink[] }) {
  const status = releaseStatus(release.status, release.mode);
  const decided = decisionText(release);
  const gate = release.gate ? GATE_TEXT[release.gate] : null;
  const name = release.components.map(({ name: component }) => component).join(', ') || 'Release';
  return (
    <div className="flex flex-col gap-3">
      {gate && isWaiting(release) && (
        <section
          className="flex flex-col gap-3 rounded-xl border border-warning bg-warning-soft p-5 sm:flex-row sm:items-center"
          aria-label="Decision needed"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="font-semibold">
              {name}: {gate.title}
            </p>
            <p className="text-sm">{gate.help}</p>
            {release.gateUntil && (
              <p className="text-sm">
                <GateCountdown until={release.gateUntil} />
              </p>
            )}
            {release.gate === 'qa' && (
              <QaPanel links={qaLinks.filter(({ component }) => release.components.some(({ name }) => name === component))} />
            )}
          </div>
        </section>
      )}
      <Card>
        <CardHeader title={`${name} · release ${release.id}`} action={<Badge tone={status.tone} dot>{status.label}</Badge>} />
        <StageStrip status={release.status} mode={release.mode} />
        <dl className="flex flex-col gap-3 p-5 text-[13px]">
          <Row label="Mode">{releaseMode(release.mode)}</Row>
          {decided && <Row label="Decisions">{decided}</Row>}
          <Row label="Versions">
            <ul className="flex flex-col gap-0.5 font-mono text-xs">
              {release.components.map(({ name: component, tag }) => (
                <li key={component}>
                  {component} <span className="text-muted-foreground">→</span> {tag}
                </li>
              ))}
            </ul>
          </Row>
          <Row label="Requested by">{release.requestedBy ?? '—'}</Row>
          <Row label="Started">{release.createdAt ? <Time value={release.createdAt} /> : '—'}</Row>
          {release.gateUntil && (
            <Row label="Rolls back by itself at">
              <Time value={release.gateUntil} />
            </Row>
          )}
          {release.snapshot && <Row label="Database snapshot">{release.snapshot}</Row>}
        </dl>
        {release.choices.length > 0 && (
          <div className="border-t px-5 py-4">
            <DecisionButtons release={release} />
          </div>
        )}
      </Card>
    </div>
  );
}

/** The releases in progress, one per component at most. */
export function CurrentReleases({ releases, qaLinks }: { releases: ProductionRelease[]; qaLinks: ProductionReleaseQaLink[] }) {
  if (releases.length === 0) {
    return <EmptyState icon={Rocket} title="No release in progress" description="Production is on its current versions." />;
  }
  return (
    <div className="flex flex-col gap-6">
      {releases.map((release) => (
        <ReleaseCard key={release.id} release={release} qaLinks={qaLinks} />
      ))}
    </div>
  );
}

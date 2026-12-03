'use client';

import type { ProductionRelease, ProductionReleaseChoice } from '@pulsegrid/shared';
import { useRefreshingAction } from '@/components/use-refreshing-action';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { apiSend } from '@/lib/browser-api';

function ComponentList({ release }: { release: ProductionRelease }) {
  return (
    <ul className="flex flex-col gap-1 rounded-lg border bg-muted/40 p-3 font-mono text-xs">
      {release.components.map(({ name, tag }) => (
        <li key={name}>
          {name} <span className="text-muted-foreground">→</span> {tag}
        </li>
      ))}
    </ul>
  );
}

interface Choice {
  label: string;
  variant: 'primary' | 'danger';
  description: string;
  success: string;
}

const choiceFor = (choice: ProductionReleaseChoice, release: ProductionRelease): Choice => {
  if (choice === 'approve') {
    return {
      label: 'Approve',
      variant: 'primary',
      description: 'QA passed. Part of the players move to these versions; the rest stay on the current ones until someone promotes it.',
      success: 'Approved. Part of the players move to it within a few minutes.',
    };
  }
  if (choice === 'promote') {
    return {
      label: 'Promote to everyone',
      variant: 'primary',
      description: 'Every player moves to these versions; the old versions are retired after the bake.',
      success: 'Promoted. Every player moves to it within a few minutes.',
    };
  }
  return {
    label: release.gate === 'qa' ? 'Reject' : 'Roll back',
    variant: 'danger',
    description:
      release.gate === 'qa'
        ? 'The new versions are removed; players never see them. Database migrations it ran stay.'
        : 'Every player goes back to the old versions within a few minutes.',
    success: 'Rolling back. It starts within about a minute.',
  };
};

/** The decisions the release can take now; each asks first, naming what it changes. */
export function DecisionButtons({ release }: { release: ProductionRelease }) {
  const { pending, run } = useRefreshingAction();

  return (
    <div className="flex flex-wrap gap-2">
      {release.choices.map((choice) => {
        const { label, variant, description, success } = choiceFor(choice, release);
        return (
          <ConfirmButton
            key={choice}
            label={label}
            triggerVariant={variant}
            title={`${label}: release ${release.id}?`}
            description={description}
            details={<ComponentList release={release} />}
            confirmLabel={label}
            confirmVariant={variant}
            disabled={pending}
            onConfirm={() =>
              run(() => apiSend('/production-releases/decide', 'POST', { decision: choice, releaseId: release.id }), success)
            }
          />
        );
      })}
    </div>
  );
}

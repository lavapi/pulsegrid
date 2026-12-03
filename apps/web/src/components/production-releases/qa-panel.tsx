'use client';

import type { ProductionReleaseQaLink, ProductionReleaseTestToken } from '@pulsegrid/shared';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { apiSendForJson } from '@/lib/browser-api';

const RESET_MS = 2000;

/** Copies the test token without ever showing it: fetched only on the click, then put on the clipboard. */
function CopyTestToken() {
  const [state, setState] = useState<'idle' | 'busy' | 'copied'>('idle');

  const copy = async () => {
    setState('busy');
    const { data, error } = await apiSendForJson<ProductionReleaseTestToken>('/production-releases/test-token', 'GET');
    if (!data) {
      setState('idle');
      toast.error(error ?? "PulseGrid couldn't read the test token.");
      return;
    }
    try {
      await navigator.clipboard.writeText(data.token);
      setState('copied');
      toast.success(`Token copied. Add it in ModHeader as the ${data.header} header.`);
      setTimeout(() => setState('idle'), RESET_MS);
    } catch {
      setState('idle');
      toast.error('Your browser blocked copying. Try again, or ask DevOps for the token.');
    }
  };

  return (
    <Button size="sm" onClick={copy} disabled={state === 'busy'}>
      {state === 'copied' ? <Check className="text-success" /> : <Copy />}
      {state === 'copied' ? 'Copied' : 'Copy test token'}
    </Button>
  );
}

/** What QA needs at the QA gate: the token for the header, and one click to each place to test. */
export function QaPanel({ links }: { links: ProductionReleaseQaLink[] }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <CopyTestToken />
        {links.map(({ url }) => (
          <Button key={url} size="sm" asChild>
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLink />
              {new URL(url).host}
            </a>
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        In ModHeader, add the header with the copied token for the site, its API and the back office, then open the links. Turn it
        off to see the live version. Use test accounts.
      </p>
    </div>
  );
}

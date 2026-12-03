/** A production release step that failed, with a sentence a person can act on. Never raw AWS text. */
export class ProductionReleaseError extends Error {
  override readonly name = 'ProductionReleaseError';
}

export const MESSAGES = {
  notSetUp: "Production releases aren't set up in PulseGrid yet.",
  noRelease: 'This release is no longer in progress.',
  notNow: "This release can't take that decision now. Refresh to see where it is.",
  alreadyDecided: (by: string | null) =>
    by ? `This release was already decided by ${by}.` : 'Someone already decided on this release.',
  cantRead: "PulseGrid couldn't read the production release right now. Try again in a minute.",
  cantReadToken: "PulseGrid couldn't read the test token. Try again in a minute, or ask DevOps for it.",
  cantDecide:
    "PulseGrid couldn't record the decision. Try again, or use the Release production workflow in GitHub.",
} as const;

/** What the decide function's refusal means, matched loosely since its wording may change. */
export const refusalMessage = (functionMessage: string | undefined): string => {
  const text = functionMessage?.toLowerCase() ?? '';
  if (/already decided|already been decided|decision already/.test(text)) return MESSAGES.alreadyDecided(null);
  if (/can(not|'t)? take|not waiting|status/.test(text)) return MESSAGES.notNow;
  if (/no release|not in progress/.test(text)) return MESSAGES.noRelease;
  return MESSAGES.cantDecide;
};

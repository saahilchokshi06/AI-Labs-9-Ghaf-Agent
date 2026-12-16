/** Wrong codes allowed for one one-time code. After that the customer needs a new code. */
export const VAULT_MAX_TRIES = 5;

export type VaultVerdict =
  | { status: 'open' }
  | { status: 'wrong'; triesLeft: number }
  | { status: 'locked' }
  | { status: 'expired' };

/** A 6-digit code from the secure random source. Values past the last whole million are drawn again, so every code is equally likely. */
export function randomVaultCode(draw: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0]!): string {
  const limit = Math.floor(2 ** 32 / 1_000_000) * 1_000_000;
  let n = draw();
  while (n >= limit) n = draw();
  return String(n % 1_000_000).padStart(6, '0');
}

/** `tries` counts this try too. A right code after the fifth wrong one does not open the vault. */
export function judgeVaultTry(tries: number, matches: boolean): VaultVerdict {
  if (tries > VAULT_MAX_TRIES) return { status: 'locked' };
  if (matches) return { status: 'open' };
  return tries === VAULT_MAX_TRIES ? { status: 'locked' } : { status: 'wrong', triesLeft: VAULT_MAX_TRIES - tries };
}

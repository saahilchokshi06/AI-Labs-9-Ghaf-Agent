import { describe, expect, it } from 'vitest';
import { issuedCutoff, messageTemplate } from '@/lib/resolution';

describe('pre-filled customer message', () => {
  it('counts the issue cut-off back from today (Doc07 s3)', () => {
    expect(issuedCutoff('3 months for a utility bill', '2026-12-11')).toBe('2026-09-11');
    expect(issuedCutoff('No limit', '2026-12-11')).toBeNull();
  });
  it('is short and names the cut-off date', () => {
    expect(messageTemplate('issued_too_long_ago', 'en', { doc: 'utility bill', issuedWithin: '3 months', today: '2026-12-11' }))
      .toBe('Utility bill too old. Send one dated 11 Sept 2026 or later.'.replace('Sept', new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(new Date('2026-09-11T00:00:00Z'))));
    expect(messageTemplate('expired', 'en', { doc: 'trade licence' })).toBe('Trade licence expired. Send the renewed one.');
  });
});

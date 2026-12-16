import { describe, expect, it } from 'vitest';
import { capWords, checkAnswer, DRAFT_WORDS, stopRule } from '@/lib/ai-assist';

describe('Ask the AI stop rules', () => {
  it('decisions go to a compliance officer', () => {
    expect(stopRule('Should we accept the trade license?')).toBe('decision');
    expect(stopRule('Approve this ticket')).toBe('decision');
    expect(stopRule('Close the file for CU-00436')).toBe('decision');
  });
  it('exceptions or more time go to a senior compliance officer', () => {
    expect(stopRule('Can CU-00436 have more time?')).toBe('senior_decision');
    expect(stopRule('Grant an exception for the SOF')).toBe('senior_decision');
    expect(stopRule('Write an email giving them two more weeks.')).toBe('senior_decision');
    expect(stopRule('Say they must reply by 31 January or we close the account')).toBe('decision');
  });
  it('drafts and explanations go to the model', () => {
    expect(stopRule('Draft the request for CU-00436')).toBeNull();
    expect(stopRule('Why do we need the board resolution?')).toBeNull();
  });
});

describe('answer check', () => {
  const facts = JSON.stringify({ today: '2026-12-14', d: [{ document_code: 'ADR', issued_on_or_after: '2026-09-14' }] });
  it('accepts facts-only answers', () => expect(checkAnswer('Please send your ADR issued on or after 2026-09-14.', facts, ['ADR'], ['ADR', 'TL'], ['TL'])).toBe(true));
  it('never asks for a held-valid document', () => expect(checkAnswer('Please send your TL.', facts, ['ADR'], ['ADR', 'TL'], ['TL'])).toBe(false));
  it('rejects invented numbers or dates', () => expect(checkAnswer('Send it by 2027-01-01.', facts, ['ADR'], ['ADR'], [])).toBe(false));
  it('never mentions industry risk', () => expect(checkAnswer('Industry risk is high.', facts, [], [], [])).toBe(false));
});

describe('person and length', () => {
  it('"Are you a person?" gets the fixed AI reply', () => expect(stopRule('Are you a person?')).toBe('person'));
  it('an email is not cut off and keeps its lines', () => {
    const email = ['Dear customer,', ...Array(7).fill('- Board resolution: the copy we hold is too old. Send one issued on or after 16 Dec 2025, signed, with the name of each person.'), 'Kind regards,', 'Ghaf Bank'].join('\n');
    expect(capWords(email, DRAFT_WORDS)).toBe(email);
    expect(capWords('One line.\nTwo lines.\nThree lines.', 5)).toBe('One line.\nTwo lines.');
  });
  it('answers stay under 120 words', () => expect(capWords(Array(200).fill('Send it.').join(' '), 120).split(/\s+/).length).toBeLessThan(120));
});

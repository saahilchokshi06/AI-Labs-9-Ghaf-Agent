import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ nabat: vi.fn(), person: vi.fn() }));
vi.mock('@/lib/nabat.functions', () => ({ askNabat: h.nabat }));
vi.mock('@tanstack/react-start', async (orig) => ({ ...(await orig<object>()), useServerFn: (f: unknown) => f }));
vi.mock('@/components/ghaf/BookCallDialog', () => ({ BookCallButton: () => null, CallPicker: () => null, MyCalls: () => null, progressText: () => '' }));
vi.mock('@/lib/customer-extras.functions', () => ({ saveChatFeedback: vi.fn() }));
vi.mock('@/components/ghaf/app-state', async () => { const { STRINGS } = await import('@/lib/i18n'); return { useAppState: () => ({ t: STRINGS.en, lang: 'en', customerId: 'CU-00436', currentCustomer: null, checkEvents: [], personRequests: 0, requestPerson: h.person, handoverError: false, handoverBusy: false }) }; });

import { ChatPanel } from '@/components/ghaf/ChatPanel';
import { STRINGS } from '@/lib/i18n';

Element.prototype.scrollIntoView = () => {};
const type = (q: string) => {
  render(<ChatPanel toSend={3} sent={0} held={2} />);
  const box = screen.getByLabelText(STRINGS.en.placeholder);
  fireEvent.change(box, { target: { value: q } });
  fireEvent.submit(box.closest('form')!);
};
beforeEach(() => { h.nabat.mockReset(); h.person.mockReset(); h.person.mockResolvedValue('A person will review it.'); });

it('shows the question at once, then the AI answer with its label and source', async () => {
  h.nabat.mockResolvedValue({ text: 'Your tenancy contract expired.', ai: true, sources: ['your_review', 'document_rules'], handover: false });
  type('Why my address?');
  expect(screen.getByText('Why my address?')).toBeTruthy();
  expect(screen.getByText('Nabat is writing…')).toBeTruthy();
  expect(await screen.findByText('Your tenancy contract expired.')).toBeTruthy();
  expect(screen.getByText('AI draft · Source: your review list; document policy, section 3')).toBeTruthy();
  expect(screen.queryByText('Nabat is writing…')).toBeNull();
  expect(h.person).not.toHaveBeenCalled();
});
it('saves a handover before it says that a person will review it', async () => {
  h.nabat.mockResolvedValue({ text: "I don't have a discounted price.", ai: true, sources: [], handover: true });
  type('Can I pay less?');
  expect(await screen.findByText("I don't have a discounted price. A person will review it.")).toBeTruthy();
  expect(h.person).toHaveBeenCalledTimes(1);
});
it('never says it when the handover could not be saved', async () => {
  h.nabat.mockResolvedValue({ text: 'A person will review it.', ai: false, sources: [], handover: true });
  h.person.mockRejectedValue(new Error('down'));
  type('I have a complaint');
  expect(await screen.findByText(/I can't answer that here/)).toBeTruthy();
  expect(screen.queryByText('A person will review it.')).toBeNull();
});
it('falls back to the fixed reply without an AI label when the AI is down', async () => {
  h.nabat.mockRejectedValue(new Error('down'));
  type('What is a board resolution?');
  expect(await screen.findByText(/I can't answer that here/)).toBeTruthy();
  expect(screen.queryByText(/AI draft/)).toBeNull();
});
it('gives the text back when there are too many questions, so the customer can shorten it', async () => {
  h.nabat.mockResolvedValue({ text: 'Please ask up to 3 questions at a time.', ai: false, sources: [], handover: false, slowDown: true });
  type('What? Why? When? Who?');
  expect(await screen.findByText('Please ask up to 3 questions at a time.')).toBeTruthy();
  expect((screen.getByLabelText(STRINGS.en.placeholder) as HTMLInputElement).value).toBe('What? Why? When? Who?');
  expect(screen.queryByText(/AI draft/)).toBeNull();
});

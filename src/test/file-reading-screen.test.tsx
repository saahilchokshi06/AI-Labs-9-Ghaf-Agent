import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('@/components/ghaf/app-state', () => ({ useAppState: () => ({ lang: 'en' }) }));

import { ReadingWarning, StaffFileReading, UnclearFile } from '@/components/ghaf/FileReading';

it('stops a dark, cut-off file: says why, what to do, and offers a person', () => {
  const person = vi.fn();
  render(<UnclearFile problems={['too_dark', 'cut_off']} onPhoto={vi.fn()} onFile={vi.fn()} onPerson={person} />);
  expect(screen.getByText('Fix needed. We cannot read this file.')).toBeTruthy();
  expect(screen.getByText(/The photo is too dark/)).toBeTruthy();
  expect(screen.getByText(/Show all four corners/)).toBeTruthy();
  fireEvent.click(screen.getByText('Ask for a person'));
  expect(person).toHaveBeenCalled();
});

it('warns about another kind of document, and says nothing about a good file', () => {
  const { container, rerender } = render(<ReadingWarning clarity="clear" problems={['wrong_document']} />);
  expect(container.textContent).toBe('AI draft: This looks like another kind of document. Check that you chose the right file.');
  rerender(<ReadingWarning clarity="clear" problems={[]} />);
  expect(container.textContent).toBe('');
});

it('shows the officer the same warning and both dates', () => {
  render(<StaffFileReading reading={{ clarity: 'clear', wrongDocument: true, dates: [{ key: 'expiryDate', read: '2027-02-14', customer: '2027-04-14' }] } as never} />);
  expect(screen.getByText(/another kind of document/)).toBeTruthy();
  expect(screen.getByText(/AI read 14 Feb 2027. The customer typed 14 Apr 2027/)).toBeTruthy();
});

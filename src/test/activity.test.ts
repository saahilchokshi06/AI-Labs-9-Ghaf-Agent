import { describe, expect, it } from 'vitest';
import { activityCsv, canViewActivityLog, ticketActivityAction } from '@/lib/activity';

describe('activity log rules', () => {
  it('only compliance and senior compliance officers can open it', () => {
    expect(canViewActivityLog('compliance_officer')).toBe(true);
    expect(canViewActivityLog('senior_compliance_officer')).toBe(true);
    expect(canViewActivityLog('service_officer')).toBe(false);
    expect(canViewActivityLog('customer')).toBe(false);
  });
  it('logs the five buttons and the checks, not other actions', () => {
    expect(ticketActivityAction('take')).toBe('take');
    expect(ticketActivityAction('ask_new_file')).toBe('ask_customer');
    expect(ticketActivityAction('accept_document')).toBe('approve');
    expect(ticketActivityAction('return_to_officer')).toBe('return');
    expect(ticketActivityAction('pass_to_compliance')).toBe('send_for_approval');
    expect(ticketActivityAction('update_checks')).toBe('run_checks');
    expect(ticketActivityAction('release')).toBeNull();
  });
  it('csv neutralises formula cells', () => {
    const csv = activityCsv([{ id: '1', created_at: 't', user_id: 'u', user_email: '=x', role: 'r', action: 'a', inputs: '{}', result_summary: 's', ticket_code: null, customer_id: null }]);
    expect(csv).toContain(`"'=x"`);
  });
});

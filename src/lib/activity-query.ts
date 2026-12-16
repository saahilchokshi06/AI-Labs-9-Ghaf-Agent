import { queryOptions } from '@tanstack/react-query';
import { ACTIVITY_ACTIONS, type ActivityFilters } from './activity';
import { getActivityLog } from './activity.functions';

export type ActivitySearch = { from?: string | undefined; to?: string | undefined; user?: string | undefined; role?: string | undefined; action?: string | undefined };
const day = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined);
export function toFilters(s: ActivitySearch): ActivityFilters {
  const from = day(s.from), to = day(s.to);
  return {
    ...(from ? { from } : {}), ...(to ? { to } : {}),
    user: (s.user ?? '').slice(0, 80),
    role: (['service_officer', 'compliance_officer', 'senior_compliance_officer'].includes(s.role ?? '') ? s.role : '') as ActivityFilters['role'],
    action: ((ACTIVITY_ACTIONS as readonly string[]).includes(s.action ?? '') ? s.action : '') as ActivityFilters['action'],
  };
}
export const activityQueryOptions = (s: ActivitySearch) => {
  const f = toFilters(s);
  return queryOptions({ queryKey: ['activity-log', f], queryFn: () => getActivityLog({ data: f }), staleTime: 0 });
};

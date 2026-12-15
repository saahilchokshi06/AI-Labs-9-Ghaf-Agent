import { queryOptions } from '@tanstack/react-query';
import { getStaffInsights } from './insights.functions';
import type { InsightsFilters } from './insights';
export const insightsQueryOptions=(filters: InsightsFilters)=>queryOptions({queryKey:['staff_insights',filters],queryFn:()=>getStaffInsights({data:filters}),staleTime:0});

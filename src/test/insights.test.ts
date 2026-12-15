import { describe,it,expect } from 'vitest';
import { defaultInsightsDates, ratioPercent, ageBucket, medianDays, failedCheckGroup, insightsFilterSchema, insightsCsv } from '@/lib/insights';
describe('Insights rules',()=>{
 it('keeps the three source baseline percentages',()=>{expect(ratioPercent(3340,5529)).toBe(60);expect(ratioPercent(262,874)).toBe(30);expect(ratioPercent(6405,6825)).toBe(94);});
 it('does not estimate a rate with no denominator',()=>{expect(ratioPercent(0,0)).toBeNull();expect(ratioPercent(0,2)).toBe(0);});
 it('defaults to 30 Dubai calendar days, including today',()=>{expect(defaultInsightsDates('2026-12-14T21:00:00Z')).toEqual({from:'2026-11-16',to:'2026-12-15'});});
 it('uses the requested open-ticket age buckets',()=>{expect([0,1,2,3,4,7,8,30].map(ageBucket)).toEqual(['0–1','0–1','2–3','2–3','4–7','4–7','8+','8+']);});
 it('computes median closure days and excludes invalid durations',()=>{expect(medianDays([8,2,4])).toBe(4);expect(medianDays([8,2,4,6])).toBe(5);expect(medianDays([-1,NaN])).toBeNull();});
 it('maps recorded checks without inventing mismatches',()=>{expect(failedCheckGroup('issued_within')).toBe('valid');expect(failedCheckGroup('pages')).toBe('readable');expect(failedCheckGroup('translation')).toBe('language');expect(failedCheckGroup('signed')).toBe('other');expect(failedCheckGroup('name_differs')).toBe('matches');expect(failedCheckGroup('wrong_document')).toBe('type');});
 it('rejects reversed dates and unsupported ticket types',()=>{expect(insightsFilterSchema.safeParse({from:'2026-12-14',to:'2026-12-01'}).success).toBe(false);expect(insightsFilterSchema.safeParse({type:'admin'}).success).toBe(false);});
 it('exports exactly displayed values and filter context with CSV escaping',()=>{const csv=insightsCsv([{label:'ADR, "bill"',value:2,baseline:75}],{from:'2026-11-15',to:'2026-12-14',document:'ADR',type:'document_check'});expect(csv).toContain('"ADR, ""bill""","2","75","2026-11-15","2026-12-14","ADR","document_check"');expect(csv.split('\r\n')).toHaveLength(2);});
});

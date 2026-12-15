import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { activityFilterSchema, canViewActivityLog, type ActivityRow } from './activity';

type LogResult = { allowed: false } | { allowed: true; rows: ActivityRow[] };

// The role comes from user_roles (resolveViewer), never from the browser.
export const getActivityLog = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => activityFilterSchema.parse(d))
  .handler(async ({ data, context }): Promise<LogResult> => {
    const { requireStaff } = await import('./viewer.server');
    const viewer = await requireStaff(context);
    const { logActivity, readActivity } = await import('./activity.server');
    if (!canViewActivityLog(viewer.role)) {
      await logActivity(context, viewer, { action: 'view_log_denied', inputs: data, summary: 'Not allowed' });
      return { allowed: false };
    }
    return { allowed: true, rows: await readActivity(data, 500) };
  });

export const downloadActivityLog = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => activityFilterSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ csv: string; count: number }> => {
    const { requireStaff } = await import('./viewer.server');
    const viewer = await requireStaff(context);
    const { logActivity, readActivity } = await import('./activity.server');
    if (!canViewActivityLog(viewer.role)) {
      await logActivity(context, viewer, { action: 'view_log_denied', inputs: data, summary: 'Not allowed (CSV)' });
      throw new Error('Not allowed');
    }
    const rows = await readActivity(data, 5000);
    const { activityCsv } = await import('./activity');
    await logActivity(context, viewer, { action: 'download_csv', inputs: data, summary: `${rows.length} rows downloaded` });
    return { csv: activityCsv(rows), count: rows.length };
  });

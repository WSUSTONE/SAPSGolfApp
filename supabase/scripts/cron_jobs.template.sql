-- pg_cron jobs running in production. Not a migration: the jobs embed the
-- project URL and a key, which differ per project. To set them up on a new
-- project, replace <SUPABASE_URL> and <SERVICE_ROLE_KEY>, then run with psql.
-- Re-running cron.schedule with an existing job name updates that job.

select cron.schedule('send-draft-reminders', '*/15 * * * *', $cron$
  SELECT send_draft_start_reminders() 
  WHERE EXISTS (
    SELECT 1 FROM drafts d
    JOIN seasons s ON s.id = d.season_id
    WHERE s.is_active = true
      AND d.status IN ('setup', 'scheduled')
      AND d.draft_date IS NOT NULL
      AND d.draft_date >= NOW()
      AND d.draft_date <= NOW() + INTERVAL '2 hours'
  );
  $cron$);
select cron.schedule('match-reminders', '0 10 * * 1', $cron$SELECT net.http_post('<SUPABASE_URL>/functions/v1/schedule-match-reminders', '{}', '{}', '{}', 5000);$cron$);
select cron.schedule('tee-time-thursday', '0 17 * * 4', $cron$
  SELECT net.http_get(
    url:='<SUPABASE_URL>/functions/v1/tee-time-notifications-thursday',
    headers:='{"Authorization": "Bearer <SERVICE_ROLE_KEY>"}'
  );
  $cron$);
select cron.schedule('tee-time-saturday', '0 17 * * 6', $cron$
  SELECT net.http_get(
    url:='<SUPABASE_URL>/functions/v1/tee-time-notifications-saturday',
    headers:='{"Authorization": "Bearer <SERVICE_ROLE_KEY>"}'
  );
  $cron$);
select cron.schedule('tee-time-sunday', '0 17 * * 0', $cron$
  SELECT net.http_get(
    url:='<SUPABASE_URL>/functions/v1/tee-time-notifications-sunday',
    headers:='{"Authorization": "Bearer <SERVICE_ROLE_KEY>"}'
  );
  $cron$);

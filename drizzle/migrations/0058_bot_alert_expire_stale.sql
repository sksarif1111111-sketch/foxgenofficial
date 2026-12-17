CREATE OR REPLACE FUNCTION public.bot_alert_expire_stale(_hours numeric)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE affected integer;
BEGIN
  -- Due long ago and still unsent: the stock or price it describes has moved on.
  UPDATE public.bot_alert_deliveries d
     SET status = 'failed', last_error = 'Expired: too old to send'
    FROM public.bot_alerts a
   WHERE a.id = d.alert_id
     AND d.status = 'pending'
     AND a.kind <> 'announcement'
     AND d.next_attempt_at < now() - make_interval(secs => greatest(1, least(coalesce(_hours, 3), 168)) * 3600);
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END $function$;

REVOKE EXECUTE ON FUNCTION public.bot_alert_expire_stale(numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bot_alert_expire_stale(numeric) TO service_role;
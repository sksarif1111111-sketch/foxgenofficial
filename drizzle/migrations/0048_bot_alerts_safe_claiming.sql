CREATE OR REPLACE FUNCTION public.bot_alert_claim(_limit integer)
RETURNS TABLE (delivery_id uuid, chat_id bigint, profile_id uuid, kind text, product_id uuid, message text, image_url text)
LANGUAGE sql SET search_path = public AS $$
  WITH picked AS (
    SELECT d.id FROM public.bot_alert_deliveries d JOIN public.bot_alerts a ON a.id = d.alert_id
    WHERE d.status = 'pending' AND d.next_attempt_at <= now()
    ORDER BY (a.kind = 'announcement') DESC, d.created_at, d.id
    LIMIT greatest(1, least(_limit, 100))
    FOR UPDATE OF d SKIP LOCKED
  ), claimed AS (
    UPDATE public.bot_alert_deliveries d SET status = 'sending', attempts = d.attempts + 1, claimed_at = now()
    FROM picked WHERE d.id = picked.id
    RETURNING d.id, d.alert_id, d.chat_id, d.profile_id, d.created_at
  )
  SELECT c.id, c.chat_id, c.profile_id, a.kind, a.product_id, a.message, a.image_url
  FROM claimed c JOIN public.bot_alerts a ON a.id = c.alert_id
  ORDER BY (a.kind = 'announcement') DESC, c.created_at, c.id
$$;
REVOKE EXECUTE ON FUNCTION public.bot_alert_claim(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bot_alert_claim(integer) TO service_role;
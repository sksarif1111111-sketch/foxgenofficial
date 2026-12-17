CREATE OR REPLACE FUNCTION public.bot_alert_enqueue(_kind text, _product_id uuid, _message text, _image_url text, _source text, _not_before timestamp with time zone)
 RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE a uuid; n integer;
BEGIN
  INSERT INTO public.bot_alerts (kind, product_id, message, image_url, source)
  VALUES (_kind, _product_id, _message, _image_url, coalesce(_source, 'admin')) RETURNING id INTO a;
  INSERT INTO public.bot_alert_deliveries (alert_id, profile_id, chat_id, next_attempt_at)
  SELECT a, p.id, p.telegram_user_id, greatest(now(), coalesce(_not_before, now()))
  FROM public.profiles p
  WHERE p.bot_blocked_at IS NULL AND p.telegram_user_id IS NOT NULL
    AND (_kind <> 'product_back' OR NOT EXISTS (
      SELECT 1 FROM public.product_stock_alerts s
      WHERE s.profile_id = p.id AND s.product_id = _product_id
        AND (s.notified_at IS NULL OR s.notified_at > now() - interval '2 hours')))
  ORDER BY p.created_at, p.id;
  GET DIAGNOSTICS n = ROW_COUNT;
  UPDATE public.bot_alerts SET audience = n WHERE id = a;
  RETURN jsonb_build_object('alert_id', a, 'audience', n);
END $function$;
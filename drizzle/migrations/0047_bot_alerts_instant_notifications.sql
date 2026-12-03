CREATE TABLE public.bot_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  message text NOT NULL,
  image_url text,
  audience integer NOT NULL DEFAULT 0,
  source text NOT NULL DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bot_alerts_kind_check CHECK (kind IN ('announcement','product_new','product_hot','product_out','product_back')),
  CONSTRAINT bot_alerts_source_check CHECK (source IN ('admin','auto'))
);
GRANT ALL ON public.bot_alerts TO service_role;
REVOKE ALL ON public.bot_alerts FROM PUBLIC, anon, authenticated;
ALTER TABLE public.bot_alerts ENABLE ROW LEVEL SECURITY;
CREATE INDEX bot_alerts_recent_idx ON public.bot_alerts (created_at DESC);
CREATE INDEX bot_alerts_product_idx ON public.bot_alerts (product_id, kind, created_at DESC);

CREATE TABLE public.bot_alert_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_id uuid NOT NULL REFERENCES public.bot_alerts(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  chat_id bigint NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bot_alert_deliveries_status_check CHECK (status IN ('pending','sending','sent','failed','blocked')),
  UNIQUE (alert_id, profile_id)
);
GRANT ALL ON public.bot_alert_deliveries TO service_role;
REVOKE ALL ON public.bot_alert_deliveries FROM PUBLIC, anon, authenticated;
ALTER TABLE public.bot_alert_deliveries ENABLE ROW LEVEL SECURITY;
CREATE INDEX bot_alert_deliveries_queue_idx ON public.bot_alert_deliveries (next_attempt_at, created_at) WHERE status IN ('pending','sending');
CREATE INDEX bot_alert_deliveries_alert_idx ON public.bot_alert_deliveries (alert_id, status);
CREATE INDEX bot_alert_deliveries_profile_idx ON public.bot_alert_deliveries (profile_id);

CREATE TABLE public.bot_stock_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  CONSTRAINT bot_stock_events_kind_check CHECK (kind IN ('product_out','product_back'))
);
GRANT ALL ON public.bot_stock_events TO service_role;
REVOKE ALL ON public.bot_stock_events FROM PUBLIC, anon, authenticated;
ALTER TABLE public.bot_stock_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX bot_stock_events_open_idx ON public.bot_stock_events (created_at) WHERE processed_at IS NULL;
CREATE INDEX bot_stock_events_product_idx ON public.bot_stock_events (product_id);

-- Stock changes on a listed product are noted for the bot; publishing or archiving is not a stock change.
CREATE OR REPLACE FUNCTION public.shop_product_stock_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE listed_old boolean; listed_new boolean; ok_old boolean; ok_new boolean;
BEGIN
  listed_old := OLD.shop_published AND OLD.status <> 'archived' AND NOT OLD.supplier_removed;
  listed_new := NEW.shop_published AND NEW.status <> 'archived' AND NOT NEW.supplier_removed;
  ok_old := OLD.availability = 'in_stock' AND (OLD.stock_mode <> 'tracked' OR coalesce(OLD.stock_quantity, 0) > 0);
  ok_new := NEW.availability = 'in_stock' AND (NEW.stock_mode <> 'tracked' OR coalesce(NEW.stock_quantity, 0) > 0);
  IF listed_old AND listed_new AND ok_old <> ok_new THEN
    INSERT INTO public.bot_stock_events (product_id, kind) VALUES (NEW.id, CASE WHEN ok_new THEN 'product_back' ELSE 'product_out' END);
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.shop_product_stock_event() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER products_bot_stock_events AFTER UPDATE OF availability, stock_mode, stock_quantity ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.shop_product_stock_event();

-- One alert plus one delivery per reachable bot user, created together so nobody is missed or doubled.
CREATE OR REPLACE FUNCTION public.bot_alert_enqueue(_kind text, _product_id uuid, _message text, _image_url text, _source text, _not_before timestamptz)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE a uuid; n integer;
BEGIN
  INSERT INTO public.bot_alerts (kind, product_id, message, image_url, source)
  VALUES (_kind, _product_id, _message, _image_url, coalesce(_source, 'admin')) RETURNING id INTO a;
  INSERT INTO public.bot_alert_deliveries (alert_id, profile_id, chat_id, next_attempt_at)
  SELECT a, p.id, p.telegram_user_id, greatest(now(), coalesce(_not_before, now()))
  FROM public.profiles p
  WHERE p.bot_blocked_at IS NULL AND p.telegram_user_id IS NOT NULL
    AND (_kind = 'announcement' OR NOT p.promo_opt_out)
    AND (_kind <> 'product_back' OR NOT EXISTS (
      SELECT 1 FROM public.product_stock_alerts s
      WHERE s.profile_id = p.id AND s.product_id = _product_id
        AND (s.notified_at IS NULL OR s.notified_at > now() - interval '2 hours')))
  ORDER BY p.created_at, p.id;
  GET DIAGNOSTICS n = ROW_COUNT;
  UPDATE public.bot_alerts SET audience = n WHERE id = a;
  RETURN jsonb_build_object('alert_id', a, 'audience', n);
END $$;
REVOKE EXECUTE ON FUNCTION public.bot_alert_enqueue(text, uuid, text, text, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bot_alert_enqueue(text, uuid, text, text, text, timestamptz) TO service_role;

-- Hands out the next due deliveries exactly once, even when two senders run together.
CREATE OR REPLACE FUNCTION public.bot_alert_claim(_limit integer)
RETURNS TABLE (delivery_id uuid, chat_id bigint, profile_id uuid, kind text, product_id uuid, message text, image_url text)
LANGUAGE sql SET search_path = public AS $$
  WITH picked AS (
    SELECT d.id FROM public.bot_alert_deliveries d
    WHERE (d.status = 'pending' AND d.next_attempt_at <= now())
       OR (d.status = 'sending' AND d.claimed_at < now() - interval '10 minutes' AND d.attempts < 3)
    ORDER BY d.created_at, d.id
    LIMIT greatest(1, least(_limit, 100))
    FOR UPDATE SKIP LOCKED
  ), claimed AS (
    UPDATE public.bot_alert_deliveries d SET status = 'sending', attempts = d.attempts + 1, claimed_at = now()
    FROM picked WHERE d.id = picked.id
    RETURNING d.id, d.alert_id, d.chat_id, d.profile_id, d.created_at
  )
  SELECT c.id, c.chat_id, c.profile_id, a.kind, a.product_id, a.message, a.image_url
  FROM claimed c JOIN public.bot_alerts a ON a.id = c.alert_id
  ORDER BY c.created_at, c.id
$$;
REVOKE EXECUTE ON FUNCTION public.bot_alert_claim(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bot_alert_claim(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.bot_alert_summary(_limit integer)
RETURNS TABLE (id uuid, kind text, product_id uuid, message text, source text, created_at timestamptz, audience integer, sent bigint, waiting bigint, failed bigint, due bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT a.id, a.kind, a.product_id, a.message, a.source, a.created_at, a.audience,
    count(*) FILTER (WHERE d.status = 'sent'),
    count(*) FILTER (WHERE d.status IN ('pending','sending')),
    count(*) FILTER (WHERE d.status IN ('failed','blocked')),
    count(*) FILTER (WHERE d.status = 'pending' AND d.next_attempt_at <= now())
  FROM (SELECT * FROM public.bot_alerts ORDER BY created_at DESC LIMIT greatest(1, least(_limit, 50))) a
  LEFT JOIN public.bot_alert_deliveries d ON d.alert_id = a.id
  GROUP BY a.id, a.kind, a.product_id, a.message, a.source, a.created_at, a.audience
  ORDER BY a.created_at DESC
$$;
REVOKE EXECUTE ON FUNCTION public.bot_alert_summary(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bot_alert_summary(integer) TO service_role;
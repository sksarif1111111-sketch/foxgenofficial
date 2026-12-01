-- Store backend specification: one order state machine, paid-only CRM outbox, delivery queue keys, cron run log.

ALTER TABLE public.shop_orders ADD COLUMN IF NOT EXISTS activation_email text;
ALTER TABLE public.shop_orders ADD COLUMN IF NOT EXISTS review_alert_sent_at timestamptz;
ALTER TABLE public.shop_customer_accounts ADD COLUMN IF NOT EXISTS linked_telegram_user_id bigint;
ALTER TABLE public.shop_customer_accounts ADD COLUMN IF NOT EXISTS linked_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS shop_customer_accounts_linked_tg_uq ON public.shop_customer_accounts (linked_telegram_user_id) WHERE linked_telegram_user_id IS NOT NULL;
ALTER TABLE public.shop_delivery_jobs ADD COLUMN IF NOT EXISTS kind text;
ALTER TABLE public.shop_delivery_jobs ADD COLUMN IF NOT EXISTS idempotency_key text;
ALTER TABLE public.shop_delivery_jobs ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS shop_delivery_jobs_idempotency_uq ON public.shop_delivery_jobs (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS shop_delivery_jobs_retry_idx ON public.shop_delivery_jobs (status, next_attempt_at) WHERE status IN ('queued','pending','failed','rate_limited');
CREATE INDEX IF NOT EXISTS shop_orders_review_alert_idx ON public.shop_orders (submitted_at) WHERE status = 'under_review' AND review_alert_sent_at IS NULL;

-- Last run of each scheduled job (service role only).
CREATE TABLE IF NOT EXISTS public.cron_runs (
  job_name text PRIMARY KEY,
  last_started_at timestamptz,
  last_finished_at timestamptz,
  last_ok boolean,
  last_error text,
  last_result jsonb,
  run_count bigint NOT NULL DEFAULT 0,
  error_count bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.cron_runs TO service_role;
ALTER TABLE public.cron_runs ENABLE ROW LEVEL SECURITY;

-- The single transition table. confirmed = payment already confirmed (wallet, Stars or approval).
CREATE OR REPLACE FUNCTION public.shop_order_transition_allowed(_from text, _to text, _confirmed boolean)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT CASE _from
  WHEN 'awaiting_payment' THEN _to IN ('under_review','awaiting_email','cancelled','expired','awaiting_fulfillment','payment_submitted')
  WHEN 'payment_submitted' THEN _to IN ('under_review','awaiting_email','cancelled','expired','rejected','awaiting_fulfillment')
  WHEN 'awaiting_email' THEN CASE WHEN _confirmed THEN _to = 'awaiting_fulfillment' ELSE _to IN ('under_review','cancelled','expired','rejected') END
  WHEN 'under_review' THEN _to IN ('awaiting_fulfillment','rejected')
  WHEN 'payment_confirmed' THEN _to IN ('awaiting_fulfillment','delivered')
  WHEN 'awaiting_fulfillment' THEN _to = 'delivered'
  ELSE false END
$$;

-- Guard every write: monotonic version, legal transitions only, delivered only after a real send.
CREATE OR REPLACE FUNCTION public.shop_orders_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 NEW.updated_at := greatest(clock_timestamp(), OLD.updated_at + interval '1 microsecond');
 IF NEW.status IS DISTINCT FROM OLD.status THEN
  IF NOT public.shop_order_transition_allowed(OLD.status, NEW.status, OLD.confirmed_at IS NOT NULL OR OLD.stock_consumed) THEN
   RAISE EXCEPTION 'ORDER_STATE_CONFLICT: % -> %', OLD.status, NEW.status USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status = 'under_review' AND (coalesce(NEW.payment_reference,'') = '' OR coalesce(NEW.payment_evidence_url,'') = '') THEN
   RAISE EXCEPTION 'ORDER_STATE_CONFLICT: payment reference and screenshot are required' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status = 'delivered' AND NOT EXISTS (
    SELECT 1 FROM public.shop_delivery_jobs j WHERE j.order_id = NEW.id AND j.status = 'sent'
      AND (j.kind = 'delivered' OR j.payload->>'fulfillment' = 'true')) THEN
   RAISE EXCEPTION 'ORDER_STATE_CONFLICT: no delivery channel succeeded' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status = 'awaiting_fulfillment' THEN
   NEW.confirmed_at := coalesce(NEW.confirmed_at, now());
   NEW.stock_consumed := true;
  ELSIF NEW.status = 'delivered' THEN
   NEW.delivered_at := coalesce(NEW.delivered_at, now());
  ELSIF NEW.status = 'rejected' THEN
   NEW.rejected_at := coalesce(NEW.rejected_at, now());
  END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS shop_orders_guard ON public.shop_orders;
CREATE TRIGGER shop_orders_guard BEFORE UPDATE ON public.shop_orders FOR EACH ROW EXECUTE FUNCTION public.shop_orders_guard();

-- One locked entry point for transitions and their side effects.
CREATE OR REPLACE FUNCTION public.shop_transition_order(_id uuid, _to text, _actor text, _reason text DEFAULT NULL, _patch jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o public.shop_orders%ROWTYPE; confirmed boolean; refunded boolean := false;
BEGIN
 SELECT * INTO o FROM public.shop_orders WHERE id = _id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
 IF o.status = _to THEN RETURN jsonb_build_object('ok', true, 'status', o.status, 'unchanged', true); END IF;
 confirmed := o.confirmed_at IS NOT NULL OR o.stock_consumed;
 IF NOT public.shop_order_transition_allowed(o.status, _to, confirmed) THEN
  RAISE EXCEPTION 'ORDER_STATE_CONFLICT: % -> %', o.status, _to USING ERRCODE = 'P0001';
 END IF;
 IF _to IN ('cancelled','expired','rejected') THEN
  IF confirmed THEN RAISE EXCEPTION 'ORDER_STATE_CONFLICT: paid orders cannot be %', _to USING ERRCODE = 'P0001'; END IF;
  PERFORM public.shop_release_stock(_id);
 END IF;
 UPDATE public.shop_orders SET
  status = _to,
  payment_reference = coalesce(_patch->>'payment_reference', payment_reference),
  payment_evidence_url = coalesce(_patch->>'payment_evidence_url', payment_evidence_url),
  submitted_at = CASE WHEN _patch ? 'submitted_at' THEN (_patch->>'submitted_at')::timestamptz ELSE submitted_at END,
  review_notes = coalesce(_patch->>'review_notes', review_notes),
  reviewed_at = CASE WHEN _to IN ('awaiting_fulfillment','rejected') AND o.status IN ('under_review','payment_submitted','awaiting_email') THEN now() ELSE reviewed_at END,
  reject_reason = CASE WHEN _to = 'rejected' THEN _reason ELSE reject_reason END
 WHERE id = _id;
 IF _to IN ('cancelled','rejected') THEN refunded := public.shop_refund_wallet_atomic(_id, coalesce(_reason, _to)); END IF;
 INSERT INTO public.shop_order_events(order_id, event, actor, details) VALUES (_id, coalesce(_patch->>'event', _to), _actor, coalesce(_reason, ''));
 RETURN jsonb_build_object('ok', true, 'from', o.status, 'status', _to, 'refunded', refunded);
END $$;
REVOKE ALL ON FUNCTION public.shop_transition_order(uuid, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_transition_order(uuid, text, text, text, jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.shop_order_transition_allowed(text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_order_transition_allowed(text, text, boolean) TO service_role;

-- Cancellation keeps its signature and delegates to the state machine.
CREATE OR REPLACE FUNCTION public.shop_cancel_atomic(_id uuid, _status text, _reason text, _actor text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF _status NOT IN ('cancelled','rejected','expired') THEN RAISE EXCEPTION 'Invalid cancellation'; END IF;
 BEGIN
  PERFORM public.shop_transition_order(_id, _status, _actor, _reason, '{}'::jsonb);
 EXCEPTION WHEN SQLSTATE 'P0001' THEN RAISE EXCEPTION 'Order cannot be cancelled' USING ERRCODE = 'P0001';
 END;
 RETURN true;
END $$;

-- CRM outbox: only paid / proof-carrying orders.
CREATE OR REPLACE FUNCTION public.shop_order_crm_eligible(o public.shop_orders)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT (coalesce(o.payment_reference,'') <> '' AND coalesce(o.payment_evidence_url,'') <> '')
   OR o.confirmed_at IS NOT NULL
   OR o.status IN ('under_review','payment_confirmed','awaiting_fulfillment','delivered','rejected')
$$;
CREATE OR REPLACE FUNCTION public.shop_enqueue_crm_order()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF NOT public.shop_order_crm_eligible(NEW) THEN RETURN NEW; END IF;
 INSERT INTO public.shop_crm_outbox(order_id, payload) VALUES (NEW.id, public.shop_crm_order_snapshot(NEW.id));
 PERFORM public.shop_set_crm_cron(true);
 RETURN NEW;
END $$;

-- Claim one version per order (newest wins, older unsent versions are superseded), never overtake an in-flight
-- version, exponential backoff via locked_until, and stop after 10 attempts (stuck).
CREATE OR REPLACE FUNCTION public.shop_claim_crm_outbox(_token uuid)
RETURNS SETOF public.shop_crm_outbox LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 UPDATE public.shop_crm_outbox o SET sent_at = now(), last_error = 'superseded', claim_token = NULL, locked_until = NULL
  WHERE o.sent_at IS NULL AND (o.locked_until IS NULL OR o.locked_until < now())
    AND EXISTS (SELECT 1 FROM public.shop_crm_outbox n WHERE n.order_id = o.order_id AND n.sent_at IS NULL AND (n.created_at, n.id) > (o.created_at, o.id));
 RETURN QUERY
 WITH picked AS (
  SELECT o.id FROM public.shop_crm_outbox o
   WHERE o.sent_at IS NULL AND o.attempts < 10 AND (o.locked_until IS NULL OR o.locked_until < now())
     AND NOT EXISTS (SELECT 1 FROM public.shop_crm_outbox x WHERE x.order_id = o.order_id AND x.id <> o.id AND x.sent_at IS NULL AND x.locked_until >= now())
   ORDER BY o.created_at, o.id LIMIT 20 FOR UPDATE SKIP LOCKED)
 UPDATE public.shop_crm_outbox q SET locked_until = now() + interval '3 minutes', claim_token = _token, attempts = q.attempts + 1
  FROM picked WHERE q.id = picked.id RETURNING q.*;
END $$;

CREATE OR REPLACE FUNCTION public.shop_claim_crm_entities(_token uuid)
RETURNS SETOF public.shop_crm_entity_outbox LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 UPDATE public.shop_crm_entity_outbox o SET sent_at = now(), last_error = 'superseded', claim_token = NULL, locked_until = NULL
  WHERE o.sent_at IS NULL AND (o.locked_until IS NULL OR o.locked_until < now())
    AND EXISTS (SELECT 1 FROM public.shop_crm_entity_outbox n WHERE n.entity = o.entity AND n.external_id = o.external_id AND n.sent_at IS NULL AND (n.created_at, n.id) > (o.created_at, o.id));
 RETURN QUERY
 WITH picked AS (
  SELECT o.id FROM public.shop_crm_entity_outbox o
   WHERE o.sent_at IS NULL AND o.attempts < 10 AND (o.locked_until IS NULL OR o.locked_until < now())
   ORDER BY o.created_at, o.id LIMIT 50 FOR UPDATE SKIP LOCKED)
 UPDATE public.shop_crm_entity_outbox q SET locked_until = now() + interval '3 minutes', claim_token = _token, attempts = q.attempts + 1
  FROM picked WHERE q.id = picked.id RETURNING q.*;
END $$;

-- Order snapshot: everything the CRM needs, never delivery content, file IDs, storage paths or keys.
CREATE OR REPLACE FUNCTION public.shop_crm_order_snapshot(_order_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT jsonb_build_object('order', jsonb_build_object(
   'id',o.id,'order_number',o.order_number,'channel',o.channel,'status',o.status,'total',o.total,'subtotal',o.subtotal,'discount',o.discount,'coupon_code',o.coupon_code,
   'currency',o.currency,'stars_total',o.stars_total,'updated_at',o.updated_at,'created_at',o.created_at,'profile_id',o.profile_id,'customer_user_id',o.customer_user_id,
   'customer_external_id',o.customer_external_id,'customer_first_seen_at',o.customer_first_seen_at,'customer_name',o.customer_name,'delivery_emails',o.delivery_emails,
   'activation_email',o.activation_email,'telegram_user_id',o.telegram_user_id,'telegram_username',p.telegram_username,'payment_method_name',o.payment_method_name,
   'payment_reference',o.payment_reference,'confirmed_at',o.confirmed_at,'delivered_at',o.delivered_at,'rejected_at',o.rejected_at,'rejected_reason',o.reject_reason,
   'has_payment_proof',(coalesce(o.payment_evidence_url,'')<>''),'proof_submitted_at',CASE WHEN coalesce(o.payment_evidence_url,'')<>'' THEN o.submitted_at END,
   'country_code',coalesce(a.country_code,p.country_code),
   'delivery_results',coalesce((SELECT jsonb_agg(jsonb_build_object('channel',j.channel,'kind',coalesce(j.kind,CASE WHEN j.payload->>'fulfillment'='true' THEN 'delivered' END),'status',j.status,'error',j.last_error,'sent_at',j.sent_at) ORDER BY j.created_at)
      FROM public.shop_delivery_jobs j WHERE j.order_id=o.id AND (j.kind='delivered' OR j.payload->>'fulfillment'='true')),'[]'::jsonb)),
  'items', coalesce((SELECT jsonb_agg(jsonb_build_object('product_id',i.product_id,'product_name',i.product_name,'quantity',i.quantity,'unit_price',i.unit_price,'line_total',i.line_total,'unit_stars',i.unit_stars,'currency',i.currency,'snapshot',jsonb_build_object('price_usdt',i.snapshot->'price_usdt')) ORDER BY i.created_at) FROM public.shop_order_items i WHERE i.order_id=o.id),'[]'::jsonb),
  'has_fulfillment', EXISTS(SELECT 1 FROM public.shop_fulfillments f WHERE f.order_id=o.id))
 FROM public.shop_orders o
 LEFT JOIN public.profiles p ON p.id=o.profile_id
 LEFT JOIN public.shop_customer_accounts a ON a.user_id=o.customer_user_id
 WHERE o.id=_order_id;
$$;

-- CRM product upsert: only fields that are sent change; INR/Stars prices are never wiped.
CREATE OR REPLACE FUNCTION public.shop_crm_upsert_product(_input jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p uuid; has_name boolean := nullif(trim(coalesce(_input->>'name','')),'') IS NOT NULL;
BEGIN
 IF nullif(trim(coalesce(_input->>'reseller_product_id','')),'') IS NULL
   OR coalesce((_input->>'stock_quantity')::integer,0)<0 OR coalesce((_input->>'price_usdt')::numeric,0)<0
   OR coalesce((_input->>'price_inr')::numeric,0)<0 OR coalesce((_input->>'price_stars')::integer,0)<0 THEN RAISE EXCEPTION 'Invalid product'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_input->>'reseller_product_id',0));
 SELECT id INTO p FROM public.products WHERE reseller_product_id=_input->>'reseller_product_id';
 IF p IS NULL THEN
  IF NOT has_name THEN RAISE EXCEPTION 'Invalid product'; END IF;
  INSERT INTO public.products(name,reseller_product_id,short_description,price_usdt,price_inr,price_stars,stock_quantity,stock_mode,image_url,shop_published,status,price,currency,is_free)
  VALUES(_input->>'name',_input->>'reseller_product_id',_input->>'short_description',(_input->>'price_usdt')::numeric,(_input->>'price_inr')::numeric,(_input->>'price_stars')::integer,coalesce((_input->>'stock_quantity')::integer,0),'tracked',_input->>'image_url',false,'draft',coalesce((_input->>'price_usdt')::numeric,0),'USDT',false) RETURNING id INTO p;
 ELSE
  UPDATE public.products SET
   name = CASE WHEN has_name THEN _input->>'name' ELSE name END,
   short_description = coalesce(_input->>'short_description', short_description),
   price_usdt = coalesce((_input->>'price_usdt')::numeric, price_usdt),
   price_inr = coalesce((_input->>'price_inr')::numeric, price_inr),
   price_stars = coalesce((_input->>'price_stars')::integer, price_stars),
   stock_quantity = coalesce((_input->>'stock_quantity')::integer, stock_quantity),
   image_url = coalesce(_input->>'image_url', image_url),
   updated_at = clock_timestamp()
  WHERE id=p;
 END IF;
 RETURN p;
END $$;

-- Customers: add opt-out, names, country and the verified Telegram link.
CREATE OR REPLACE FUNCTION public.shop_enqueue_customer(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb; s jsonb;
BEGIN
 IF _id IS NULL THEN RETURN; END IF;
 s := public.shop_customer_stats(_id);
 SELECT jsonb_build_object('entity','customers','external_id',p.id,'name',trim(coalesce(p.first_name,'')||' '||coalesce(p.last_name,'')),'status',p.status,'amount',null,'currency',null,'updated_at',clock_timestamp(),
  'data',jsonb_build_object('customer_external_id',p.id,'channel','telegram',
   'member_number','M-'||lpad(p.member_number::text,greatest(6,length(p.member_number::text)),'0'),
   'name',trim(coalesce(p.first_name,'')||' '||coalesce(p.last_name,'')),'first_name',p.first_name,'last_name',p.last_name,'country_code',p.country_code,
   'email',s->>'last_email','telegram_user_id',p.telegram_user_id,'telegram_username',p.telegram_username,
   'joined_at',p.created_at,'first_seen_at',p.created_at,
   'wallet_balance',coalesce(w.balance_usd,0),'wallet_currency','USD',
   'credit_balance',p.credits_available,'credits_earned',p.credits_earned,'credits_spent',p.credits_spent,
   'total_orders',(s->>'total_orders')::int,'total_spent',s->'total_spent','last_order_at',s->'last_order_at',
   'promo_opt_out',coalesce(p.promo_opt_out,false),'bot_blocked',p.bot_blocked_at IS NOT NULL))
 INTO r FROM public.profiles p LEFT JOIN public.wallets w ON w.profile_id=p.id WHERE p.id=_id;
 IF r IS NULL THEN
  SELECT jsonb_build_object('entity','customers','external_id',a.user_id,'name',coalesce(nullif(trim(concat_ws(' ',a.first_name,a.middle_name,a.last_name)),''),a.email,''),'status','active','amount',null,'currency',null,'updated_at',clock_timestamp(),
   'data',jsonb_build_object('customer_external_id',a.user_id,'channel','website',
    'member_number','M-'||lpad(a.member_number::text,greatest(6,length(a.member_number::text)),'0'),
    'name',coalesce(nullif(trim(concat_ws(' ',a.first_name,a.middle_name,a.last_name)),''),u.raw_user_meta_data->>'display_name',a.email,''),
    'first_name',a.first_name,'middle_name',a.middle_name,'last_name',a.last_name,'country_code',a.country_code,
    'email',a.email,'telegram_user_id',a.linked_telegram_user_id,'telegram_username',null,'telegram_linked_at',a.linked_at,
    'joined_at',a.created_at,'first_seen_at',a.created_at,
    'wallet_balance',0,'wallet_currency','USD','credit_balance',0,'credits_earned',0,'credits_spent',0,
    'total_orders',(s->>'total_orders')::int,'total_spent',s->'total_spent','last_order_at',s->'last_order_at','promo_opt_out',false))
  INTO r FROM public.shop_customer_accounts a LEFT JOIN auth.users u ON u.id=a.user_id WHERE a.user_id=_id;
 END IF;
 IF r IS NOT NULL THEN INSERT INTO public.shop_crm_entity_outbox(entity,external_id,payload) VALUES('customers',_id,r); PERFORM public.shop_set_crm_cron(true); END IF;
END $$;

-- Book a CRM sale only once payment is actually confirmed (pre-review awaiting_email is not paid).
CREATE OR REPLACE FUNCTION public.crm_log_shop_sale()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _paid_states text[] := ARRAY['awaiting_email','awaiting_fulfillment','completed','delivered'];
  _cust uuid; _order uuid; _cur char(3); _total numeric := 0; _it record; _crm public.crm_products%ROWTYPE; _unit numeric; _cost numeric;
BEGIN
  IF NEW.confirmed_at IS NULL OR NOT (NEW.status = ANY(_paid_states)) THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.confirmed_at IS NOT NULL AND OLD.status = ANY(_paid_states) THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.crm_orders WHERE external_order_id = 'shop:' || NEW.id::text) THEN RETURN NEW; END IF;
  _cur := CASE WHEN upper(coalesce(NEW.currency,'USD')) IN ('XTR','USDT') THEN 'USD' ELSE upper(left(coalesce(NEW.currency,'USD'),3)) END;
  IF NEW.telegram_user_id IS NOT NULL THEN
    SELECT id INTO _cust FROM public.crm_customers WHERE telegram_user_id = NEW.telegram_user_id;
    IF _cust IS NULL THEN
      INSERT INTO public.crm_customers (name, telegram_user_id)
      VALUES (coalesce(nullif(trim(NEW.customer_name),''), 'Telegram ' || NEW.telegram_user_id), NEW.telegram_user_id)
      RETURNING id INTO _cust;
    END IF;
  END IF;
  INSERT INTO public.crm_orders (customer_id, status, payment_status, currency, subtotal, discount, total, source, notes, external_order_id, ordered_at)
  VALUES (_cust, 'confirmed', 'paid', _cur, 0, 0, 0,
          CASE WHEN NEW.channel ILIKE '%telegram%' OR NEW.telegram_user_id IS NOT NULL THEN 'Bot' ELSE 'Website' END,
          'Store order ' || coalesce(NEW.order_number, NEW.id::text), 'shop:' || NEW.id::text, coalesce(NEW.confirmed_at, now()))
  RETURNING id INTO _order;
  FOR _it IN
    SELECT i.product_name, i.quantity, i.unit_price, i.currency, p.price_usdt, p.reseller_product_id
    FROM public.shop_order_items i LEFT JOIN public.products p ON p.id = i.product_id WHERE i.order_id = NEW.id
  LOOP
    _crm := NULL;
    IF _it.reseller_product_id IS NOT NULL THEN SELECT * INTO _crm FROM public.crm_products WHERE reseller_product_id = _it.reseller_product_id; END IF;
    _unit := CASE WHEN upper(coalesce(_it.currency, NEW.currency)) = 'XTR' THEN coalesce(_it.price_usdt, 0) ELSE coalesce(_it.unit_price, 0) END;
    _cost := coalesce(_crm.wholesale_price, _crm.default_cost_price, 0);
    INSERT INTO public.crm_order_items (order_id, product_id, product_name, quantity, unit_sale_price, unit_cost_price, currency)
    VALUES (_order, _crm.id, _it.product_name, greatest(_it.quantity,1), _unit, _cost, _cur);
    _total := _total + round(_unit * greatest(_it.quantity,1), 2);
  END LOOP;
  UPDATE public.crm_orders SET subtotal = _total, total = _total WHERE id = _order;
  IF _total > 0 THEN
    INSERT INTO public.crm_payments (order_id, amount, currency, method, reference, status, paid_at, fee)
    VALUES (_order, _total, _cur, coalesce(nullif(NEW.payment_method_name,''), CASE WHEN NEW.currency='XTR' THEN 'Telegram Stars' ELSE 'other' END),
            NEW.telegram_charge_id, 'completed', now(), 0);
  END IF;
  RETURN NEW;
END $$;

-- Website accounts re-sync when the verified Telegram link changes.
CREATE OR REPLACE FUNCTION public.shop_customer_account_changed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN PERFORM public.shop_enqueue_customer(NEW.user_id); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS shop_customer_accounts_crm_directory ON public.shop_customer_accounts;
CREATE TRIGGER shop_customer_accounts_crm_directory AFTER UPDATE OF linked_telegram_user_id, linked_at ON public.shop_customer_accounts FOR EACH ROW EXECUTE FUNCTION public.shop_customer_account_changed();
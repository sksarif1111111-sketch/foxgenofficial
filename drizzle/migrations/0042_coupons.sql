CREATE TABLE public.shop_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  description text,
  discount_type text NOT NULL DEFAULT 'percent' CHECK (discount_type IN ('percent','fixed')),
  value numeric NOT NULL CHECK (value > 0),
  min_order_usd numeric NOT NULL DEFAULT 0 CHECK (min_order_usd >= 0),
  max_discount_usd numeric CHECK (max_discount_usd IS NULL OR max_discount_usd > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  max_total_uses integer CHECK (max_total_uses IS NULL OR max_total_uses > 0),
  per_customer_limit integer CHECK (per_customer_limit IS NULL OR per_customer_limit > 0),
  product_ids uuid[] NOT NULL DEFAULT '{}',
  channels text[] NOT NULL DEFAULT '{website,telegram}',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX shop_coupons_code_key ON public.shop_coupons (upper(regexp_replace(code,'\s','','g')));
GRANT ALL ON public.shop_coupons TO service_role;
ALTER TABLE public.shop_coupons ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.shop_coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES public.shop_coupons(id) ON DELETE CASCADE,
  order_id uuid NOT NULL UNIQUE REFERENCES public.shop_orders(id) ON DELETE CASCADE,
  customer_key text NOT NULL,
  currency text NOT NULL,
  amount numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX shop_coupon_redemptions_coupon_idx ON public.shop_coupon_redemptions (coupon_id, customer_key);
GRANT ALL ON public.shop_coupon_redemptions TO service_role;
ALTER TABLE public.shop_coupon_redemptions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.shop_bot_coupon_choices (
  profile_id uuid PRIMARY KEY,
  code text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.shop_bot_coupon_choices TO service_role;
ALTER TABLE public.shop_bot_coupon_choices ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.shop_orders ADD COLUMN subtotal numeric, ADD COLUMN discount numeric NOT NULL DEFAULT 0, ADD COLUMN coupon_code text;

INSERT INTO public.shop_coupons(code,aliases,description,discount_type,value) VALUES ('FOXGEN STUDENT','{FOXGENSTUDENT10}','Student discount — 10% off every product','percent',10);

-- Validates a coupon for one product line; returns the discount in the order currency or raises a customer-readable error.
CREATE OR REPLACE FUNCTION public.shop_coupon_evaluate(_code text, _product_id uuid, _channel text, _currency text, _subtotal numeric, _customer_key text, _lock boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.shop_coupons%ROWTYPE; norm text; used integer; mine integer; usd_sub numeric; rate numeric; d numeric; cap numeric;
BEGIN
  norm := upper(regexp_replace(coalesce(_code,''),'\s','','g'));
  IF norm = '' THEN RAISE EXCEPTION 'COUPON: Enter a coupon code.'; END IF;
  SELECT * INTO c FROM public.shop_coupons WHERE upper(regexp_replace(code,'\s','','g'))=norm OR norm = ANY (SELECT upper(regexp_replace(a,'\s','','g')) FROM unnest(aliases) a) LIMIT 1;
  IF NOT FOUND OR NOT c.active THEN RAISE EXCEPTION 'COUPON: This coupon code is not valid.'; END IF;
  IF _lock THEN PERFORM 1 FROM public.shop_coupons WHERE id=c.id FOR UPDATE; END IF;
  IF c.starts_at IS NOT NULL AND now() < c.starts_at THEN RAISE EXCEPTION 'COUPON: This coupon is not active yet.'; END IF;
  IF c.ends_at IS NOT NULL AND now() > c.ends_at THEN RAISE EXCEPTION 'COUPON: This coupon has expired.'; END IF;
  IF NOT (_channel = ANY (c.channels)) THEN RAISE EXCEPTION 'COUPON: This coupon cannot be used here.'; END IF;
  IF cardinality(c.product_ids) > 0 AND NOT (_product_id = ANY (c.product_ids)) THEN RAISE EXCEPTION 'COUPON: This coupon is not valid for this product.'; END IF;
  IF c.max_total_uses IS NOT NULL THEN SELECT count(*) INTO used FROM public.shop_coupon_redemptions WHERE coupon_id=c.id; IF used >= c.max_total_uses THEN RAISE EXCEPTION 'COUPON: This coupon has been used up.'; END IF; END IF;
  IF c.per_customer_limit IS NOT NULL AND _customer_key IS NOT NULL THEN SELECT count(*) INTO mine FROM public.shop_coupon_redemptions WHERE coupon_id=c.id AND customer_key=_customer_key; IF mine >= c.per_customer_limit THEN RAISE EXCEPTION 'COUPON: You have already used this coupon.'; END IF; END IF;
  rate := CASE WHEN _currency='INR' THEN public.shop_inr_rate() ELSE 1 END;
  usd_sub := _subtotal / rate;
  IF usd_sub < c.min_order_usd THEN RAISE EXCEPTION 'COUPON: Minimum order for this coupon is $%.', to_char(c.min_order_usd,'FM999990.00'); END IF;
  d := CASE WHEN c.discount_type='percent' THEN _subtotal * least(c.value,100) / 100 ELSE c.value * rate END;
  IF c.max_discount_usd IS NOT NULL THEN cap := c.max_discount_usd * rate; d := least(d, cap); END IF;
  d := least(round(d,2), _subtotal);
  RETURN jsonb_build_object('couponId',c.id,'code',c.code,'type',c.discount_type,'value',c.value,'discount',d,'total',round(_subtotal-d,2));
END $$;
REVOKE EXECUTE ON FUNCTION public.shop_coupon_evaluate(text,uuid,text,text,numeric,text,boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_coupon_evaluate(text,uuid,text,text,numeric,text,boolean) TO service_role;

-- Frees a coupon use when its order is cancelled, rejected or expires.
CREATE OR REPLACE FUNCTION public.shop_release_coupon_redemption() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IN ('cancelled','rejected','expired') AND OLD.status IS DISTINCT FROM NEW.status THEN
    DELETE FROM public.shop_coupon_redemptions WHERE order_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER shop_orders_release_coupon AFTER UPDATE OF status ON public.shop_orders FOR EACH ROW EXECUTE FUNCTION public.shop_release_coupon_redemption();

CREATE OR REPLACE FUNCTION public.shop_create_order_atomic(_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p public.products%ROWTYPE; m public.payment_methods%ROWTYPE; o public.shop_orders%ROWTYPE; qty integer; cur text; unit numeric; stars integer; expiry integer; pid uuid; _buyer_channel text; ck text; wallet boolean:=false; sub numeric; disc numeric:=0; cq jsonb; ccode text; cust text;
BEGIN
 _buyer_channel:=_input->>'channel'; pid:=nullif(_input->>'profileId','')::uuid; qty:=(_input->>'quantity')::integer; ck:=nullif(_input->>'checkoutKey','');
 IF _buyer_channel NOT IN ('website','telegram') OR qty IS NULL OR qty<1 THEN RAISE EXCEPTION 'Invalid order'; END IF;
 IF ck IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended(ck,0)); SELECT * INTO o FROM public.shop_orders WHERE checkout_key=ck; IF FOUND THEN RETURN to_jsonb(o); END IF; END IF;
 SELECT * INTO p FROM public.products WHERE id=(_input->>'productId')::uuid FOR UPDATE;
 IF NOT FOUND OR NOT p.shop_published OR p.status='archived' OR p.availability<>'in_stock' THEN RAISE EXCEPTION 'Product unavailable'; END IF;
 IF qty< p.min_per_order OR qty>p.max_per_order OR (p.stock_mode='tracked' AND coalesce(p.stock_quantity,0)<qty) THEN RAISE EXCEPTION 'Quantity exceeds available stock or purchase limits'; END IF;
 IF _buyer_channel='telegram' AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=pid AND telegram_user_id=(_input->>'telegramUserId')::bigint) THEN RAISE EXCEPTION 'Buyer mismatch'; END IF;
 IF nullif(_input->>'paymentMethodId','') IS NOT NULL THEN
 SELECT * INTO m FROM public.payment_methods WHERE id=(_input->>'paymentMethodId')::uuid AND enabled;
 IF NOT FOUND OR m.channel<>_buyer_channel OR m.provider NOT IN ('wallet','upi','binance_id','usdt_bep20') THEN RAISE EXCEPTION 'Payment method unavailable'; END IF;
 cur:=m.currency;
 unit:=CASE WHEN cur='INR' THEN coalesce(p.price_inr, CASE WHEN p.price_usdt IS NOT NULL THEN round(p.price_usdt*public.shop_inr_rate(),2) END) ELSE p.price_usdt END;
 wallet:=m.provider='wallet';
 IF unit IS NULL OR unit<=0 OR (wallet AND pid IS NULL) THEN RAISE EXCEPTION 'Price or wallet unavailable'; END IF;
 ELSE
 IF _buyer_channel<>'telegram' OR coalesce(p.price_stars,0)<=0 THEN RAISE EXCEPTION 'Choose an available payment method'; END IF;
 cur:='XTR'; stars:=p.price_stars;
 END IF;
 ccode:=nullif(btrim(_input->>'couponCode'),'');
 IF ccode IS NOT NULL THEN
 IF cur='XTR' THEN RAISE EXCEPTION 'COUPON: Coupons cannot be used with Telegram Stars.'; END IF;
 cust:=coalesce('user:'||nullif(_input->>'customerUserId',''),'tg:'||nullif(_input->>'telegramUserId',''),'profile:'||pid::text);
 cq:=public.shop_coupon_evaluate(ccode,p.id,_buyer_channel,cur,round(unit*qty,2),cust,true);
 disc:=(cq->>'discount')::numeric; ccode:=cq->>'code';
 END IF;
 sub:=CASE WHEN unit IS NOT NULL THEN round(unit*qty,2) END;
 SELECT CASE WHEN value ~ '^[0-9]+$' THEN greatest(1,least(value::integer,1440)) ELSE 20 END INTO expiry FROM public.app_settings WHERE key='shop_unpaid_expiry_minutes'; expiry:=coalesce(expiry,20);
 IF p.stock_mode='tracked' THEN UPDATE public.products SET stock_quantity=stock_quantity-qty,updated_at=now() WHERE id=p.id; END IF;
 INSERT INTO public.shop_orders(profile_id,customer_user_id,telegram_user_id,customer_name,channel,status,currency,total,stars_total,payment_method_id,payment_method_name,payment_network,payment_recipient,stock_reserved,expires_at,checkout_key,subtotal,discount,coupon_code)
 VALUES(pid,nullif(_input->>'customerUserId','')::uuid,nullif(_input->>'telegramUserId','')::bigint,_input->>'customerName',_buyer_channel,'awaiting_payment',cur,CASE WHEN unit IS NOT NULL THEN round(unit*qty,2)-disc END,stars*qty,m.id,coalesce(m.name,'Telegram Stars'),m.network,m.recipient,true,now()+make_interval(mins=>expiry),ck,sub,disc,ccode) RETURNING * INTO o;
 INSERT INTO public.shop_order_items(order_id,product_id,product_name,quantity,unit_price,line_total,unit_stars,currency,snapshot) VALUES(o.id,p.id,p.name,qty,unit,round(unit*qty,2),stars,cur,jsonb_build_object('name',p.name,'duration_label',p.duration_label,'features',p.features,'terms',p.terms,'delivery_method',p.delivery_method,'requires_buyer_email',CASE WHEN _buyer_channel='telegram' THEN p.requires_buyer_email ELSE true END,'price_usdt',p.price_usdt,'price_inr',p.price_inr,'price_stars',p.price_stars));
 IF cq IS NOT NULL THEN INSERT INTO public.shop_coupon_redemptions(coupon_id,order_id,customer_key,currency,amount) VALUES((cq->>'couponId')::uuid,o.id,cust,cur,disc); END IF;
 IF wallet THEN
 IF NOT public.wallet_debit(pid,o.total,o.id,p.name||' x'||qty) THEN RAISE EXCEPTION 'Insufficient wallet balance'; END IF;
 UPDATE public.shop_orders SET payment_reference='WALLET-'||o.order_number,status=CASE WHEN _buyer_channel='telegram' AND NOT p.requires_buyer_email THEN 'awaiting_fulfillment' ELSE 'awaiting_email' END,submitted_at=now(),confirmed_at=now(),stock_consumed=true,updated_at=now() WHERE id=o.id RETURNING * INTO o;
 END IF;
 INSERT INTO public.shop_order_events(order_id,event,actor,details) VALUES(o.id,'order_created','customer',p.name||' x'||qty);
 RETURN to_jsonb(o);
END $function$;
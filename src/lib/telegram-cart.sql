CREATE TABLE public.shop_bot_carts (
 profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 items jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(items)='array' AND jsonb_array_length(items)<=20),
 checkout_key uuid NOT NULL DEFAULT gen_random_uuid(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.shop_bot_carts TO service_role;
ALTER TABLE public.shop_bot_carts ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.shop_bot_cart_requests (
 profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 request_key text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(profile_id,request_key)
);
GRANT ALL ON public.shop_bot_cart_requests TO service_role;
ALTER TABLE public.shop_bot_cart_requests ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.shop_bot_cart_change(_profile uuid,_product uuid,_quantity integer,_add boolean,_request text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.shop_bot_carts%ROWTYPE; p public.products%ROWTYPE; n integer; v jsonb;
BEGIN
 IF _request IS NULL OR length(_request)>200 OR _quantity IS NULL THEN RAISE EXCEPTION 'Invalid cart change'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_profile AND telegram_user_id IS NOT NULL) THEN RAISE EXCEPTION 'Buyer unavailable'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE id=_profile AND status<>'active') AND EXISTS(SELECT 1 FROM public.social_tasks WHERE enabled) THEN RAISE EXCEPTION 'Complete community tasks before ordering'; END IF;
 INSERT INTO public.shop_bot_carts(profile_id) VALUES(_profile) ON CONFLICT DO NOTHING;
 SELECT * INTO c FROM public.shop_bot_carts WHERE profile_id=_profile FOR UPDATE;
 INSERT INTO public.shop_bot_cart_requests(profile_id,request_key) VALUES(_profile,_request) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN to_jsonb(c); END IF;
 n:=CASE WHEN _add THEN coalesce((SELECT (x->>'quantity')::integer FROM jsonb_array_elements(c.items) x WHERE x->>'id'=_product::text),0)+_quantity ELSE _quantity END;
 IF n<0 OR n>100 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
 IF n>0 THEN
  SELECT * INTO p FROM public.products WHERE id=_product FOR UPDATE;
  IF NOT FOUND OR NOT p.shop_published OR p.status='archived' OR p.supplier_removed OR p.hidden_as_duplicate OR p.availability<>'in_stock' OR coalesce(p.price_usdt,p.price_inr,0)<=0 THEN RAISE EXCEPTION 'Product unavailable'; END IF;
  IF n<p.min_per_order OR n>p.max_per_order OR (p.stock_mode='tracked' AND coalesce(p.stock_quantity,0)<n) THEN RAISE EXCEPTION 'Quantity exceeds available stock or purchase limits'; END IF;
 END IF;
 SELECT coalesce(jsonb_agg(x),'[]') INTO v FROM jsonb_array_elements(c.items) x WHERE x->>'id'<>_product::text;
 IF n>0 THEN v:=v||jsonb_build_array(jsonb_build_object('id',_product,'quantity',n)); END IF;
 IF jsonb_array_length(v)>20 THEN RAISE EXCEPTION 'Cart can hold up to 20 products'; END IF;
 UPDATE public.shop_bot_carts SET items=v,checkout_key=gen_random_uuid(),updated_at=now() WHERE profile_id=_profile RETURNING * INTO c;
 RETURN to_jsonb(c);
END $$;
REVOKE ALL ON FUNCTION public.shop_bot_cart_change(uuid,uuid,integer,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.shop_bot_cart_change(uuid,uuid,integer,boolean,text) TO service_role;
CREATE OR REPLACE FUNCTION public.shop_checkout_bot_cart(_profile uuid, _key uuid, _method uuid, _coupon text DEFAULT NULL, _create boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.products%ROWTYPE; m public.payment_methods%ROWTYPE; o public.shop_orders%ROWTYPE; line jsonb; details jsonb:='[]'; qty integer; unit numeric; sub numeric:=0; disc numeric:=0; cq jsonb; code text:=nullif(btrim(_coupon),''); buyer uuid:=_profile; ck text:='botcart:'||_profile::text||':'||_key::text; expiry integer; cart public.shop_bot_carts%ROWTYPE; person public.profiles%ROWTYPE;
BEGIN
 SELECT * INTO person FROM public.profiles WHERE id=_profile;
 IF NOT FOUND OR person.telegram_user_id IS NULL THEN RAISE EXCEPTION 'Buyer unavailable'; END IF;
 IF person.status<>'active' AND EXISTS(SELECT 1 FROM public.social_tasks WHERE enabled) THEN RAISE EXCEPTION 'Complete community tasks before ordering'; END IF;
 SELECT * INTO cart FROM public.shop_bot_carts WHERE profile_id=_profile FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cart is empty'; END IF;
 IF _create THEN
  IF ck IS NULL THEN RAISE EXCEPTION 'Checkout key required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(ck,0));
  SELECT * INTO o FROM public.shop_orders WHERE checkout_key=ck;
  IF FOUND THEN
   IF o.profile_id IS DISTINCT FROM buyer OR o.channel<>'telegram' THEN RAISE EXCEPTION 'Buyer mismatch'; END IF;
   RETURN to_jsonb(o);
  END IF;
 END IF;
 IF cart.checkout_key IS DISTINCT FROM _key THEN RAISE EXCEPTION 'Cart changed. Open your cart again'; END IF;
 IF jsonb_array_length(cart.items) NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Cart is empty'; END IF;
 SELECT * INTO m FROM public.payment_methods WHERE id=_method AND enabled AND channel='telegram' AND provider IN ('wallet','upi','binance_id','usdt_bep20') AND (provider='wallet' OR nullif(recipient,'') IS NOT NULL);
 IF NOT FOUND OR m.currency NOT IN ('INR','USD','USDT') THEN RAISE EXCEPTION 'Payment method unavailable'; END IF;
 FOR line IN SELECT value FROM jsonb_array_elements(cart.items) ORDER BY value->>'id' LOOP
  qty:=(line->>'quantity')::integer;
  IF qty IS NULL OR qty NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
  SELECT * INTO p FROM public.products WHERE id=(line->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR NOT p.shop_published OR p.status='archived' OR p.availability<>'in_stock' OR p.supplier_removed OR p.hidden_as_duplicate THEN RAISE EXCEPTION 'Product unavailable'; END IF;
  IF qty<p.min_per_order OR qty>p.max_per_order OR (p.stock_mode='tracked' AND coalesce(p.stock_quantity,0)<qty) THEN RAISE EXCEPTION 'Quantity exceeds available stock or purchase limits'; END IF;
  unit:=CASE WHEN m.currency='INR' THEN coalesce(p.price_inr,round(p.price_usdt*public.shop_inr_rate(),2)) ELSE p.price_usdt END;
  IF unit IS NULL OR unit<=0 THEN RAISE EXCEPTION 'Price unavailable'; END IF;
  sub:=sub+round(unit*qty,2);
  details:=details||jsonb_build_array(jsonb_build_object('id',p.id,'name',p.name,'quantity',qty,'unit_price',unit,'line_total',round(unit*qty,2),'snapshot',jsonb_build_object('name',p.name,'duration_label',p.duration_label,'features',p.features,'terms',p.terms,'delivery_method','telegram_chat','requires_buyer_email',false,'price_usdt',p.price_usdt,'price_inr',p.price_inr,'price_stars',p.price_stars)));
 END LOOP;
 IF code IS NOT NULL THEN
  FOR line IN SELECT value FROM jsonb_array_elements(details) LOOP
   cq:=public.shop_coupon_evaluate(code,(line->>'id')::uuid,'telegram',m.currency,sub,'tg:'||person.telegram_user_id::text,_create);
  END LOOP;
  disc:=(cq->>'discount')::numeric; code:=cq->>'code';
 END IF;
 IF NOT _create THEN RETURN jsonb_build_object('items',details,'subtotal',sub,'discount',disc,'total',sub-disc,'currency',m.currency,'coupon_code',code); END IF;
 SELECT CASE WHEN value ~ '^[0-9]+$' THEN greatest(1,least(value::integer,1440)) ELSE 20 END INTO expiry FROM public.app_settings WHERE key='shop_unpaid_expiry_minutes'; expiry:=coalesce(expiry,20);
 INSERT INTO public.shop_orders(profile_id,telegram_user_id,customer_name,channel,status,currency,total,payment_method_id,payment_method_name,payment_network,payment_recipient,stock_reserved,expires_at,checkout_key,subtotal,discount,coupon_code)
 VALUES(buyer,person.telegram_user_id,concat_ws(' ',person.first_name,person.last_name),'telegram','awaiting_payment',m.currency,sub-disc,m.id,m.name,m.network,m.recipient,true,now()+make_interval(mins=>expiry),ck,sub,disc,code) RETURNING * INTO o;
 FOR line IN SELECT value FROM jsonb_array_elements(details) LOOP
  INSERT INTO public.shop_order_items(order_id,product_id,product_name,quantity,unit_price,line_total,currency,snapshot) VALUES(o.id,(line->>'id')::uuid,line->>'name',(line->>'quantity')::integer,(line->>'unit_price')::numeric,(line->>'line_total')::numeric,m.currency,line->'snapshot');
  UPDATE public.products SET stock_quantity=stock_quantity-(line->>'quantity')::integer,updated_at=now() WHERE id=(line->>'id')::uuid AND stock_mode='tracked';
 END LOOP;
 IF cq IS NOT NULL THEN INSERT INTO public.shop_coupon_redemptions(coupon_id,order_id,customer_key,currency,amount) VALUES((cq->>'couponId')::uuid,o.id,'tg:'||person.telegram_user_id::text,m.currency,disc); END IF;
 IF m.provider='wallet' THEN
  IF NOT public.wallet_debit(buyer,o.total,o.id,'Cart '||o.order_number) THEN RAISE EXCEPTION 'Insufficient wallet balance'; END IF;
  UPDATE public.shop_orders SET payment_reference='WALLET-'||o.order_number,status='awaiting_fulfillment',submitted_at=now(),confirmed_at=now(),stock_consumed=true,updated_at=now() WHERE id=o.id RETURNING * INTO o;
 END IF;
 UPDATE public.shop_bot_carts SET items='[]',updated_at=now() WHERE profile_id=buyer;
 INSERT INTO public.shop_order_events(order_id,event,actor,details) VALUES(o.id,'order_created','customer','Cart: '||jsonb_array_length(details)||' products');
 RETURN to_jsonb(o);
END $$;
REVOKE ALL ON FUNCTION public.shop_checkout_bot_cart(uuid,uuid,uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.shop_checkout_bot_cart(uuid,uuid,uuid,text,boolean) TO service_role;
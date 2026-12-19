CREATE OR REPLACE FUNCTION public.shop_checkout_cart(_input jsonb, _create boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.products%ROWTYPE; m public.payment_methods%ROWTYPE; o public.shop_orders%ROWTYPE; line jsonb; details jsonb:='[]'; qty integer; unit numeric; sub numeric:=0; disc numeric:=0; cq jsonb; code text:=nullif(btrim(_input->>'couponCode'),''); buyer uuid:=(_input->>'customerUserId')::uuid; ck text:=nullif(_input->>'checkoutKey',''); expiry integer;
BEGIN
 IF buyer IS NULL OR jsonb_typeof(_input->'items') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid cart'; END IF;
 IF jsonb_array_length(_input->'items') NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Invalid cart'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_input->'items') x GROUP BY x->>'id' HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate cart product'; END IF;
 IF _create THEN
  IF ck IS NULL THEN RAISE EXCEPTION 'Checkout key required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(ck,0));
  SELECT * INTO o FROM public.shop_orders WHERE checkout_key=ck;
  IF FOUND THEN
   IF o.customer_user_id IS DISTINCT FROM buyer OR o.channel<>'website' THEN RAISE EXCEPTION 'Buyer mismatch'; END IF;
   RETURN to_jsonb(o);
  END IF;
 END IF;
 SELECT * INTO m FROM public.payment_methods WHERE id=(_input->>'paymentMethodId')::uuid AND enabled AND channel='website' AND provider IN ('upi','binance_id','usdt_bep20');
 IF NOT FOUND OR m.currency NOT IN ('INR','USD','USDT') THEN RAISE EXCEPTION 'Payment method unavailable'; END IF;
 FOR line IN SELECT value FROM jsonb_array_elements(_input->'items') ORDER BY value->>'id' LOOP
  qty:=(line->>'quantity')::integer;
  IF qty IS NULL OR qty NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
  SELECT * INTO p FROM public.products WHERE id=(line->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR NOT p.shop_published OR p.status='archived' OR p.availability<>'in_stock' OR p.supplier_removed OR p.hidden_as_duplicate THEN RAISE EXCEPTION 'Product unavailable'; END IF;
  IF qty<p.min_per_order OR qty>p.max_per_order OR (p.stock_mode='tracked' AND coalesce(p.stock_quantity,0)<qty) THEN RAISE EXCEPTION 'Quantity exceeds available stock or purchase limits'; END IF;
  unit:=CASE WHEN m.currency='INR' THEN coalesce(p.price_inr,round(p.price_usdt*public.shop_inr_rate(),2)) ELSE p.price_usdt END;
  IF unit IS NULL OR unit<=0 THEN RAISE EXCEPTION 'Price unavailable'; END IF;
  sub:=sub+round(unit*qty,2);
  details:=details||jsonb_build_array(jsonb_build_object('id',p.id,'name',p.name,'quantity',qty,'unit_price',unit,'line_total',round(unit*qty,2),'snapshot',jsonb_build_object('name',p.name,'duration_label',p.duration_label,'features',p.features,'terms',p.terms,'delivery_method',p.delivery_method,'requires_buyer_email',true,'price_usdt',p.price_usdt,'price_inr',p.price_inr,'price_stars',p.price_stars)));
 END LOOP;
 IF code IS NOT NULL THEN
  FOR line IN SELECT value FROM jsonb_array_elements(details) LOOP
   cq:=public.shop_coupon_evaluate(code,(line->>'id')::uuid,'website',m.currency,sub,'user:'||buyer::text,_create);
  END LOOP;
  disc:=(cq->>'discount')::numeric; code:=cq->>'code';
 END IF;
 IF NOT _create THEN RETURN jsonb_build_object('items',details,'subtotal',sub,'discount',disc,'total',sub-disc,'currency',m.currency,'coupon_code',code); END IF;
 SELECT CASE WHEN value ~ '^[0-9]+$' THEN greatest(1,least(value::integer,1440)) ELSE 20 END INTO expiry FROM public.app_settings WHERE key='shop_unpaid_expiry_minutes'; expiry:=coalesce(expiry,20);
 INSERT INTO public.shop_orders(customer_user_id,customer_name,channel,status,currency,total,payment_method_id,payment_method_name,payment_network,payment_recipient,stock_reserved,expires_at,checkout_key,subtotal,discount,coupon_code)
 VALUES(buyer,_input->>'customerName','website','awaiting_payment',m.currency,sub-disc,m.id,m.name,m.network,m.recipient,true,now()+make_interval(mins=>expiry),ck,sub,disc,code) RETURNING * INTO o;
 FOR line IN SELECT value FROM jsonb_array_elements(details) LOOP
  INSERT INTO public.shop_order_items(order_id,product_id,product_name,quantity,unit_price,line_total,currency,snapshot) VALUES(o.id,(line->>'id')::uuid,line->>'name',(line->>'quantity')::integer,(line->>'unit_price')::numeric,(line->>'line_total')::numeric,m.currency,line->'snapshot');
  UPDATE public.products SET stock_quantity=stock_quantity-(line->>'quantity')::integer,updated_at=now() WHERE id=(line->>'id')::uuid AND stock_mode='tracked';
 END LOOP;
 IF cq IS NOT NULL THEN INSERT INTO public.shop_coupon_redemptions(coupon_id,order_id,customer_key,currency,amount) VALUES((cq->>'couponId')::uuid,o.id,'user:'||buyer::text,m.currency,disc); END IF;
 INSERT INTO public.shop_order_events(order_id,event,actor,details) VALUES(o.id,'order_created','customer','Cart: '||jsonb_array_length(details)||' products');
 RETURN to_jsonb(o);
END $$;
REVOKE ALL ON FUNCTION public.shop_checkout_cart(jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.shop_checkout_cart(jsonb,boolean) TO service_role;
-- Privileged test session only; every fixture is rolled back. No external messages/payments.
DO $$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); m uuid:=gen_random_uuid(); c jsonb; o jsonb; again jsonb; k uuid; n integer;
BEGIN
 BEGIN
  INSERT INTO public.profiles(id,telegram_user_id,referral_code,status) VALUES(buyer,-90000000001,'test-'||buyer::text,'active'),(other,-90000000002,'test-'||other::text,'active');
  INSERT INTO public.products(id,name,shop_published,status,availability,stock_mode,stock_quantity,min_per_order,max_per_order,price_usdt,price_inr) VALUES(a,'Bot cart test A',true,'active','in_stock','tracked',10,1,100,2.26,226),(b,'Bot cart test B',true,'active','in_stock','tracked',10,1,100,1.2,120);
  INSERT INTO public.payment_methods(id,name,channel,provider,currency,recipient) VALUES(m,'Bot test UPI','telegram','upi','INR','test-not-a-payment');
  PERFORM public.shop_bot_cart_change(buyer,a,2,true,'test-add-a');
  PERFORM public.shop_bot_cart_change(buyer,a,2,true,'test-add-a');
  c:=public.shop_bot_cart_change(buyer,b,1,true,'test-add-b');
  IF (c->'items'->0->>'quantity')::integer<>2 THEN RAISE EXCEPTION 'Duplicate add'; END IF;
  k:=(c->>'checkout_key')::uuid;
  o:=public.shop_checkout_bot_cart(buyer,k,m,NULL,false);
  IF (o->>'total')::numeric<>572 THEN RAISE EXCEPTION 'Incorrect total'; END IF;
  BEGIN
   PERFORM public.shop_checkout_bot_cart(other,k,m,NULL,true);
   RAISE EXCEPTION 'Other buyer accepted' USING ERRCODE='ZX002';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL; END;
  o:=public.shop_checkout_bot_cart(buyer,k,m,NULL,true);again:=public.shop_checkout_bot_cart(buyer,k,m,NULL,true);
  IF o->>'id'<>again->>'id' OR o->>'channel'<>'telegram' OR o->>'profile_id'<>buyer::text OR o->>'customer_user_id' IS NOT NULL THEN RAISE EXCEPTION 'Retry/channel isolation failure'; END IF;
  SELECT count(*) INTO n FROM public.shop_order_items WHERE order_id=(o->>'id')::uuid AND snapshot->>'requires_buyer_email'='false';
  IF n<>2 THEN RAISE EXCEPTION 'Items/email failure'; END IF;
  IF (SELECT jsonb_array_length(items) FROM public.shop_bot_carts WHERE profile_id=buyer)<>0 THEN RAISE EXCEPTION 'Cart not cleared'; END IF;
  PERFORM public.shop_cancel_atomic((o->>'id')::uuid,'cancelled','Bot cart test','test');
  IF (SELECT stock_quantity FROM public.products WHERE id=a)<>10 OR (SELECT stock_quantity FROM public.products WHERE id=b)<>10 THEN RAISE EXCEPTION 'Stock not restored'; END IF;
  PERFORM public.shop_bot_cart_change(buyer,a,1,true,'new-a');c:=public.shop_bot_cart_change(buyer,b,1,true,'new-b');
  BEGIN
   UPDATE public.products SET stock_quantity=0 WHERE id=b;
   PERFORM public.shop_checkout_bot_cart(buyer,(c->>'checkout_key')::uuid,m,NULL,true);
   RAISE EXCEPTION 'Invalid stock accepted' USING ERRCODE='ZX002';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL; END;
  IF (SELECT stock_quantity FROM public.products WHERE id=a)<>10 THEN RAISE EXCEPTION 'Partial stock reservation'; END IF;
  RAISE EXCEPTION 'Rollback fixtures' USING ERRCODE='ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'PASS: bot cart duplicate add, total, buyer isolation, one order/two items, checkout retry, no email, cancellation and atomic stock rollback'; END;
END $$;

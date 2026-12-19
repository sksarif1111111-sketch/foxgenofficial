-- Run in a privileged test session. Every fixture is rolled back in a subtransaction.
DO $$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); m uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); input jsonb; o jsonb; again jsonb; n integer;
BEGIN
 BEGIN
  INSERT INTO public.products(id,name,shop_published,status,availability,stock_mode,stock_quantity,min_per_order,max_per_order,price_usdt,price_inr)
  VALUES(a,'Cart test A',true,'active','in_stock','tracked',10,1,100,2.26,226),(b,'Cart test B',true,'active','in_stock','tracked',10,1,100,1.2,120);
  INSERT INTO public.payment_methods(id,name,channel,provider,currency,recipient) VALUES(m,'Cart test UPI','website','upi','INR','test-not-a-payment');
  input:=jsonb_build_object('customerUserId',buyer,'paymentMethodId',m,'checkoutKey','cart-test:'||gen_random_uuid(),'items',jsonb_build_array(jsonb_build_object('id',a,'quantity',2),jsonb_build_object('id',b,'quantity',1)));
  o:=public.shop_checkout_cart(input,false);
  IF (o->>'total')::numeric<>572 THEN RAISE EXCEPTION 'Incorrect total'; END IF;
  o:=public.shop_checkout_cart(input,true); again:=public.shop_checkout_cart(input,true);
  IF o->>'id'<>again->>'id' THEN RAISE EXCEPTION 'Duplicate retry order'; END IF;
  SELECT count(*) INTO n FROM public.shop_order_items WHERE order_id=(o->>'id')::uuid;
  IF n<>2 THEN RAISE EXCEPTION 'Missing cart items'; END IF;
  IF (SELECT stock_quantity FROM public.products WHERE id=a)<>8 OR (SELECT stock_quantity FROM public.products WHERE id=b)<>9 THEN RAISE EXCEPTION 'Incorrect reservation'; END IF;
  PERFORM public.shop_cancel_atomic((o->>'id')::uuid,'cancelled','Cart test','test');
  IF (SELECT stock_quantity FROM public.products WHERE id=a)<>10 OR (SELECT stock_quantity FROM public.products WHERE id=b)<>10 THEN RAISE EXCEPTION 'Stock not restored'; END IF;
  BEGIN
   PERFORM public.shop_checkout_cart(input||jsonb_build_object('checkoutKey','cart-test:'||gen_random_uuid(),'items',jsonb_build_array(jsonb_build_object('id',a,'quantity',1),jsonb_build_object('id',b,'quantity',11))),true);
   RAISE EXCEPTION 'Invalid stock accepted' USING ERRCODE='ZX002';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL; END;
  IF (SELECT stock_quantity FROM public.products WHERE id=a)<>10 THEN RAISE EXCEPTION 'Partial stock reservation'; END IF;
  RAISE EXCEPTION 'Rollback fixtures' USING ERRCODE='ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'PASS: combined total, one order/two items, retry, cancellation and invalid stock'; END;
END $$;

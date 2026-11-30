UPDATE public.payment_methods SET enabled=false, updated_at=now() WHERE provider='usdt_solana' OR name ILIKE '%solana%';
UPDATE public.payment_methods SET name='USDT (BEP-20)', network='BNB Smart Chain (BEP-20)', recipient='0x7D80e3E0D91728a63F8B6131dA40475Ca16c76DC', updated_at=now() WHERE provider='usdt_bep20';
INSERT INTO public.payment_methods(name,provider,currency,network,recipient,recipient_label,channel,enabled,display_order,config,instructions)
SELECT 'USDT (BEP-20)','usdt_bep20','USDT','BNB Smart Chain (BEP-20)','0x7D80e3E0D91728a63F8B6131dA40475Ca16c76DC','Wallet address','website',true,30,'{}'::jsonb,'Send USDT only on BNB Smart Chain (BEP-20). Other networks will be lost.'
WHERE NOT EXISTS (SELECT 1 FROM public.payment_methods WHERE provider='usdt_bep20' AND channel='website');
INSERT INTO public.app_settings(key,value) VALUES('inr_per_usd','100') ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.shop_inr_rate() RETURNS numeric LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT coalesce((SELECT CASE WHEN value ~ '^[0-9]+(\.[0-9]+)?$' AND value::numeric>0 THEN value::numeric END FROM public.app_settings WHERE key='inr_per_usd'),100) $$;

CREATE OR REPLACE FUNCTION public.shop_create_order_atomic(_input jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.products%ROWTYPE; m public.payment_methods%ROWTYPE; o public.shop_orders%ROWTYPE; qty integer; cur text; unit numeric; stars integer; expiry integer; pid uuid; _buyer_channel text; ck text; wallet boolean:=false;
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
 SELECT CASE WHEN value ~ '^[0-9]+$' THEN greatest(1,least(value::integer,1440)) ELSE 20 END INTO expiry FROM public.app_settings WHERE key='shop_unpaid_expiry_minutes'; expiry:=coalesce(expiry,20);
 IF p.stock_mode='tracked' THEN UPDATE public.products SET stock_quantity=stock_quantity-qty,updated_at=now() WHERE id=p.id; END IF;
 INSERT INTO public.shop_orders(profile_id,customer_user_id,telegram_user_id,customer_name,channel,status,currency,total,stars_total,payment_method_id,payment_method_name,payment_network,payment_recipient,stock_reserved,expires_at,checkout_key)
 VALUES(pid,nullif(_input->>'customerUserId','')::uuid,nullif(_input->>'telegramUserId','')::bigint,_input->>'customerName',_buyer_channel,'awaiting_payment',cur,CASE WHEN unit IS NOT NULL THEN round(unit*qty,2) END,stars*qty,m.id,coalesce(m.name,'Telegram Stars'),m.network,m.recipient,true,now()+make_interval(mins=>expiry),ck) RETURNING * INTO o;
 INSERT INTO public.shop_order_items(order_id,product_id,product_name,quantity,unit_price,line_total,unit_stars,currency,snapshot) VALUES(o.id,p.id,p.name,qty,unit,round(unit*qty,2),stars,cur,jsonb_build_object('name',p.name,'duration_label',p.duration_label,'features',p.features,'terms',p.terms,'delivery_method',p.delivery_method,'requires_buyer_email',CASE WHEN _buyer_channel='telegram' THEN p.requires_buyer_email ELSE true END,'price_usdt',p.price_usdt,'price_inr',p.price_inr,'price_stars',p.price_stars));
 IF wallet THEN
 IF NOT public.wallet_debit(pid,o.total,o.id,p.name||' x'||qty) THEN RAISE EXCEPTION 'Insufficient wallet balance'; END IF;
 UPDATE public.shop_orders SET payment_reference='WALLET-'||o.order_number,status=CASE WHEN _buyer_channel='telegram' AND NOT p.requires_buyer_email THEN 'awaiting_fulfillment' ELSE 'awaiting_email' END,submitted_at=now(),confirmed_at=now(),stock_consumed=true,updated_at=now() WHERE id=o.id RETURNING * INTO o;
 END IF;
 INSERT INTO public.shop_order_events(order_id,event,actor,details) VALUES(o.id,'order_created','customer',p.name||' x'||qty);
 RETURN to_jsonb(o);
END $function$;

CREATE OR REPLACE FUNCTION public.shop_set_crm_cron(_active boolean)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE j bigint;
BEGIN
  SELECT job_id INTO j FROM public.shop_cron_jobs WHERE name='shop-crm-outbox-retry';
  IF j IS NULL THEN
    INSERT INTO public.bot_error_logs(category,message) VALUES('crm_cron','CRM retry job shop-crm-outbox-retry is not registered');
    RETURN;
  END IF;
  BEGIN PERFORM cron.alter_job(j, active := _active);
  EXCEPTION WHEN others THEN
    RAISE WARNING 'shop_set_crm_cron failed: %', SQLERRM;
    INSERT INTO public.bot_error_logs(category,message) VALUES('crm_cron','Could not switch CRM retry job: '||left(SQLERRM,300));
  END;
END $function$;

CREATE TABLE public.product_stock_alerts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 notify_pending_at timestamptz,
 notified_at timestamptz,
 UNIQUE(profile_id,product_id));
GRANT ALL ON public.product_stock_alerts TO service_role;
ALTER TABLE public.product_stock_alerts ENABLE ROW LEVEL SECURITY;
CREATE INDEX product_stock_alerts_product_idx ON public.product_stock_alerts(product_id) WHERE notified_at IS NULL;
CREATE INDEX product_stock_alerts_pending_idx ON public.product_stock_alerts(notify_pending_at) WHERE notify_pending_at IS NOT NULL AND notified_at IS NULL;

CREATE OR REPLACE FUNCTION public.shop_product_restocked() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE was boolean; now_ok boolean;
BEGIN
 was := OLD.shop_published AND OLD.status<>'archived' AND NOT OLD.supplier_removed AND OLD.availability='in_stock' AND (OLD.stock_mode<>'tracked' OR coalesce(OLD.stock_quantity,0)>0);
 now_ok := NEW.shop_published AND NEW.status<>'archived' AND NOT NEW.supplier_removed AND NEW.availability='in_stock' AND (NEW.stock_mode<>'tracked' OR coalesce(NEW.stock_quantity,0)>0);
 IF now_ok AND NOT was THEN
  UPDATE public.product_stock_alerts SET notify_pending_at=now() WHERE product_id=NEW.id AND notified_at IS NULL AND notify_pending_at IS NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER products_restock_alerts AFTER UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.shop_product_restocked();

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS promo_opt_out boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS bot_blocked_at timestamptz;

ALTER TABLE public.shop_customer_accounts ADD COLUMN IF NOT EXISTS first_name text, ADD COLUMN IF NOT EXISTS middle_name text, ADD COLUMN IF NOT EXISTS last_name text, ADD COLUMN IF NOT EXISTS country_code text;
CREATE UNIQUE INDEX IF NOT EXISTS shop_customer_accounts_email_lower_uq ON public.shop_customer_accounts(lower(email)) WHERE email IS NOT NULL;

CREATE OR REPLACE FUNCTION public.shop_auth_customer_changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE md jsonb := coalesce(NEW.raw_user_meta_data,'{}'::jsonb); cc text;
BEGIN
 cc := upper(nullif(left(md->>'country_code',2),''));
 IF cc !~ '^[A-Z]{2}$' THEN cc := NULL; END IF;
 INSERT INTO public.shop_customer_accounts(user_id,email,first_name,middle_name,last_name,country_code,created_at,updated_at)
 VALUES(NEW.id,NEW.email,nullif(left(md->>'first_name',80),''),nullif(left(md->>'middle_name',80),''),nullif(left(md->>'last_name',80),''),cc,NEW.created_at,now())
 ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,first_name=excluded.first_name,middle_name=excluded.middle_name,last_name=excluded.last_name,country_code=excluded.country_code,updated_at=now();
 PERFORM public.shop_enqueue_customer(NEW.id); RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.shop_enqueue_customer(_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r jsonb; s jsonb;
BEGIN
 IF _id IS NULL THEN RETURN; END IF;
 s := public.shop_customer_stats(_id);
 SELECT jsonb_build_object('entity','customers','external_id',p.id,'name',trim(coalesce(p.first_name,'')||' '||coalesce(p.last_name,'')),'status',p.status,'amount',null,'currency',null,'updated_at',clock_timestamp(),
  'data',jsonb_build_object('customer_external_id',p.id,'channel','telegram',
   'member_number','M-'||lpad(p.member_number::text,greatest(6,length(p.member_number::text)),'0'),
   'name',trim(coalesce(p.first_name,'')||' '||coalesce(p.last_name,'')),
   'email',s->>'last_email','telegram_user_id',p.telegram_user_id,'telegram_username',p.telegram_username,
   'joined_at',p.created_at,'first_seen_at',p.created_at,
   'wallet_balance',coalesce(w.balance_usd,0),'wallet_currency','USD',
   'credit_balance',p.credits_available,'credits_earned',p.credits_earned,'credits_spent',p.credits_spent,
   'total_orders',(s->>'total_orders')::int,'total_spent',s->'total_spent','last_order_at',s->'last_order_at'))
 INTO r FROM public.profiles p LEFT JOIN public.wallets w ON w.profile_id=p.id WHERE p.id=_id;
 IF r IS NULL THEN
  SELECT jsonb_build_object('entity','customers','external_id',a.user_id,'name',coalesce(nullif(trim(concat_ws(' ',a.first_name,a.middle_name,a.last_name)),''),a.email,''),'status','active','amount',null,'currency',null,'updated_at',clock_timestamp(),
   'data',jsonb_build_object('customer_external_id',a.user_id,'channel','website',
    'member_number','M-'||lpad(a.member_number::text,greatest(6,length(a.member_number::text)),'0'),
    'name',coalesce(nullif(trim(concat_ws(' ',a.first_name,a.middle_name,a.last_name)),''),u.raw_user_meta_data->>'display_name',a.email,''),
    'first_name',a.first_name,'middle_name',a.middle_name,'last_name',a.last_name,'country_code',a.country_code,
    'email',a.email,'telegram_user_id',null,'telegram_username',null,
    'joined_at',a.created_at,'first_seen_at',a.created_at,
    'wallet_balance',0,'wallet_currency','USD','credit_balance',0,'credits_earned',0,'credits_spent',0,
    'total_orders',(s->>'total_orders')::int,'total_spent',s->'total_spent','last_order_at',s->'last_order_at'))
  INTO r FROM public.shop_customer_accounts a LEFT JOIN auth.users u ON u.id=a.user_id WHERE a.user_id=_id;
 END IF;
 IF r IS NOT NULL THEN INSERT INTO public.shop_crm_entity_outbox(entity,external_id,payload) VALUES('customers',_id,r); PERFORM public.shop_set_crm_cron(true); END IF;
END $function$;

UPDATE public.shop_customer_accounts a SET first_name=coalesce(a.first_name,nullif(left(u.raw_user_meta_data->>'first_name',80),'')), middle_name=coalesce(a.middle_name,nullif(left(u.raw_user_meta_data->>'middle_name',80),'')) FROM auth.users u WHERE u.id=a.user_id;
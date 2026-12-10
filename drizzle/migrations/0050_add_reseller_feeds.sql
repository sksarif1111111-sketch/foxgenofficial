CREATE TABLE public.reseller_feeds (
  id text PRIMARY KEY CHECK (id ~ '^api[0-9]+$'),
  name text NOT NULL,
  feed_url text NOT NULL,
  key_cipher text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.reseller_feeds TO service_role;
ALTER TABLE public.reseller_feeds ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.shop_supplier_of(_rid text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN _rid IS NULL THEN NULL
    WHEN _rid ~ '^api[0-9]+:' THEN split_part(_rid, ':', 1)
    WHEN _rid LIKE 'custom:%' THEN 'custom'
    WHEN _rid LIKE 'digihup:%' THEN 'digihup'
    ELSE 'reseller' END
$$;

CREATE OR REPLACE FUNCTION public.shop_guard_supplier_product()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE provider text; disabled boolean;
BEGIN
 IF NEW.reseller_product_id IS NOT NULL THEN
 provider:=public.shop_supplier_of(NEW.reseller_product_id);
 SELECT value='true' INTO disabled FROM public.app_settings WHERE key='supplier_disabled_'||provider;
 IF COALESCE(disabled,false) OR NEW.supplier_removed THEN NEW.supplier_removed:=true; NEW.shop_published:=false; NEW.status:='archived'; NEW.availability:='out_of_stock'; END IF;
 END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.shop_remove_supplier(_provider text)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE affected integer;
BEGIN
 IF _provider NOT IN ('reseller','digihup','custom') AND _provider !~ '^api[0-9]+$' THEN RAISE EXCEPTION 'Unknown supplier'; END IF;
 INSERT INTO public.app_settings(key,value,updated_at) VALUES('supplier_disabled_'||_provider,'true',now()) ON CONFLICT(key) DO UPDATE SET value='true',updated_at=now();
 UPDATE public.products SET supplier_removed=true,shop_published=false,status='archived',availability='out_of_stock',updated_at=now() WHERE reseller_product_id IS NOT NULL AND public.shop_supplier_of(reseller_product_id)=_provider;
 GET DIAGNOSTICS affected=ROW_COUNT;
 UPDATE public.crm_products SET active=false,updated_at=now() WHERE reseller_product_id IS NOT NULL AND public.shop_supplier_of(reseller_product_id)=_provider;
 UPDATE public.store_offers SET status='archived',updated_at=now() WHERE source=_provider OR product_id IN (SELECT id FROM public.products WHERE supplier_removed AND reseller_product_id IS NOT NULL AND public.shop_supplier_of(reseller_product_id)=_provider);
 RETURN affected;
END $function$;
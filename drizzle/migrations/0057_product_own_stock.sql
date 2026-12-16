ALTER TABLE public.products ADD COLUMN IF NOT EXISTS own_stock boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.products.own_stock IS 'Owner sells this supplier product from his own stock: supplier sync and the removed-supplier guard leave its stock and listing alone.';

CREATE OR REPLACE FUNCTION public.shop_guard_supplier_product()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE provider text; disabled boolean;
BEGIN
 IF NEW.reseller_product_id IS NULL THEN
  NEW.own_stock := false;
  RETURN NEW;
 END IF;
 -- Removing the product by hand always wins over own stock.
 IF TG_OP = 'UPDATE' AND NEW.supplier_removed AND NOT OLD.supplier_removed THEN NEW.own_stock := false; END IF;
 provider := public.shop_supplier_of(NEW.reseller_product_id);
 SELECT value = 'true' INTO disabled FROM public.app_settings WHERE key = 'supplier_disabled_' || provider;
 disabled := COALESCE(disabled, false);
 IF NEW.own_stock THEN
  NEW.supplier_removed := false;
  -- Own counted stock sold out: follow the connected reseller again.
  IF TG_OP = 'UPDATE' AND NOT disabled AND OLD.own_stock AND NEW.stock_mode = 'tracked'
     AND COALESCE(NEW.stock_quantity, 0) <= 0 AND COALESCE(OLD.stock_quantity, 0) > 0 THEN
   NEW.own_stock := false;
  END IF;
 ELSIF disabled OR NEW.supplier_removed THEN
  NEW.supplier_removed := true; NEW.shop_published := false; NEW.status := 'archived'; NEW.availability := 'out_of_stock';
 END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.shop_remove_supplier(_provider text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE affected integer;
BEGIN
 IF _provider NOT IN ('reseller','digihup','custom') AND _provider !~ '^api[0-9]+$' THEN RAISE EXCEPTION 'Unknown supplier'; END IF;
 INSERT INTO public.app_settings(key,value,updated_at) VALUES('supplier_disabled_'||_provider,'true',now()) ON CONFLICT(key) DO UPDATE SET value='true',updated_at=now();
 -- Products the owner sells from his own stock stay listed.
 UPDATE public.products SET supplier_removed=true,shop_published=false,status='archived',availability='out_of_stock',updated_at=now() WHERE reseller_product_id IS NOT NULL AND NOT own_stock AND public.shop_supplier_of(reseller_product_id)=_provider;
 GET DIAGNOSTICS affected=ROW_COUNT;
 UPDATE public.crm_products SET active=false,updated_at=now() WHERE reseller_product_id IS NOT NULL AND public.shop_supplier_of(reseller_product_id)=_provider;
 UPDATE public.store_offers SET status='archived',updated_at=now() WHERE source=_provider OR product_id IN (SELECT id FROM public.products WHERE supplier_removed AND reseller_product_id IS NOT NULL AND public.shop_supplier_of(reseller_product_id)=_provider);
 RETURN affected;
END $function$;
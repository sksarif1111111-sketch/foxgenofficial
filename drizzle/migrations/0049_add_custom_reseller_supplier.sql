CREATE OR REPLACE FUNCTION public.shop_guard_supplier_product() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE provider text; disabled boolean;
BEGIN
 IF NEW.reseller_product_id IS NOT NULL THEN
 provider:=CASE WHEN NEW.reseller_product_id LIKE 'custom:%' THEN 'custom' WHEN NEW.reseller_product_id LIKE 'digihup:%' THEN 'digihup' ELSE 'reseller' END;
 SELECT value='true' INTO disabled FROM public.app_settings WHERE key='supplier_disabled_'||provider;
 IF COALESCE(disabled,false) OR NEW.supplier_removed THEN NEW.supplier_removed:=true; NEW.shop_published:=false; NEW.status:='archived'; NEW.availability:='out_of_stock'; END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.shop_remove_supplier(_provider text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE affected integer;
BEGIN
 IF _provider NOT IN ('reseller','digihup','custom') THEN RAISE EXCEPTION 'Unknown supplier'; END IF;
 INSERT INTO public.app_settings(key,value,updated_at) VALUES('supplier_disabled_'||_provider,'true',now()) ON CONFLICT(key) DO UPDATE SET value='true',updated_at=now();
 UPDATE public.products SET supplier_removed=true,shop_published=false,status='archived',availability='out_of_stock',updated_at=now() WHERE reseller_product_id IS NOT NULL AND (CASE WHEN reseller_product_id LIKE 'custom:%' THEN 'custom' WHEN reseller_product_id LIKE 'digihup:%' THEN 'digihup' ELSE 'reseller' END)=_provider;
 GET DIAGNOSTICS affected=ROW_COUNT;
 UPDATE public.crm_products SET active=false,updated_at=now() WHERE reseller_product_id IS NOT NULL AND (CASE WHEN reseller_product_id LIKE 'custom:%' THEN 'custom' WHEN reseller_product_id LIKE 'digihup:%' THEN 'digihup' ELSE 'reseller' END)=_provider;
 UPDATE public.store_offers SET status='archived',updated_at=now() WHERE source=_provider OR product_id IN (SELECT id FROM public.products WHERE supplier_removed AND reseller_product_id IS NOT NULL AND (CASE WHEN reseller_product_id LIKE 'custom:%' THEN 'custom' WHEN reseller_product_id LIKE 'digihup:%' THEN 'digihup' ELSE 'reseller' END)=_provider);
 RETURN affected;
END $$;
REVOKE ALL ON FUNCTION public.shop_remove_supplier(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.shop_remove_supplier(text) TO service_role;
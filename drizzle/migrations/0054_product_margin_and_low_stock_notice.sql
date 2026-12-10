ALTER TABLE public.products ADD COLUMN IF NOT EXISTS margin_override numeric;
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_margin_override_check;
ALTER TABLE public.products ADD CONSTRAINT products_margin_override_check CHECK (margin_override IS NULL OR (margin_override >= 0 AND margin_override <= 1000));

ALTER TABLE public.bot_alerts DROP CONSTRAINT bot_alerts_kind_check;
ALTER TABLE public.bot_alerts ADD CONSTRAINT bot_alerts_kind_check CHECK (kind = ANY (ARRAY['announcement','product_new','product_hot','product_out','product_back','product_low','product_price_up','product_price_down']));
ALTER TABLE public.bot_stock_events DROP CONSTRAINT bot_stock_events_kind_check;
ALTER TABLE public.bot_stock_events ADD CONSTRAINT bot_stock_events_kind_check CHECK (kind = ANY (ARRAY['product_out','product_back','product_low']));

CREATE OR REPLACE FUNCTION public.shop_product_stock_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE listed_old boolean; listed_new boolean; ok_old boolean; ok_new boolean;
BEGIN
  listed_old := OLD.shop_published AND OLD.status <> 'archived' AND NOT OLD.supplier_removed;
  listed_new := NEW.shop_published AND NEW.status <> 'archived' AND NOT NEW.supplier_removed;
  ok_old := OLD.availability = 'in_stock' AND (OLD.stock_mode <> 'tracked' OR coalesce(OLD.stock_quantity, 0) > 0);
  ok_new := NEW.availability = 'in_stock' AND (NEW.stock_mode <> 'tracked' OR coalesce(NEW.stock_quantity, 0) > 0);
  IF listed_old AND listed_new AND ok_old <> ok_new THEN
    INSERT INTO public.bot_stock_events (product_id, kind) VALUES (NEW.id, CASE WHEN ok_new THEN 'product_back' ELSE 'product_out' END);
  ELSIF listed_old AND listed_new AND ok_old AND ok_new AND NEW.stock_mode = 'tracked'
    AND NEW.stock_quantity BETWEEN 1 AND 3
    AND (OLD.stock_mode <> 'tracked' OR coalesce(OLD.stock_quantity, 0) > 3) THEN
    INSERT INTO public.bot_stock_events (product_id, kind) VALUES (NEW.id, 'product_low');
  END IF;
  RETURN NEW;
END $function$;
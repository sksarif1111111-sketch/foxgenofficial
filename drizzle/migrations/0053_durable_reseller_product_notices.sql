CREATE TABLE public.reseller_notice_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('product_new','product_price_up','product_price_down')),
 old_usd numeric, new_usd numeric, old_inr numeric, new_inr numeric,
 created_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz
);
GRANT ALL ON public.reseller_notice_events TO service_role;
ALTER TABLE public.reseller_notice_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX reseller_notice_pending_idx ON public.reseller_notice_events(created_at,id) WHERE processed_at IS NULL;
CREATE INDEX reseller_notice_product_idx ON public.reseller_notice_events(product_id);
CREATE FUNCTION public.record_reseller_notice() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.reseller_product_id IS NULL OR NEW.supplier_removed THEN RETURN NEW; END IF;
 IF TG_OP='INSERT' THEN
  INSERT INTO public.reseller_notice_events(product_id,kind,new_usd,new_inr) VALUES(NEW.id,'product_new',NEW.price_usdt,NEW.price_inr);
 ELSIF NEW.price_usdt IS DISTINCT FROM OLD.price_usdt OR NEW.price_inr IS DISTINCT FROM OLD.price_inr THEN
  INSERT INTO public.reseller_notice_events(product_id,kind,old_usd,new_usd,old_inr,new_inr)
  VALUES(NEW.id,CASE WHEN coalesce(NEW.price_usdt,0)>coalesce(OLD.price_usdt,0) OR (NEW.price_usdt IS NOT DISTINCT FROM OLD.price_usdt AND coalesce(NEW.price_inr,0)>coalesce(OLD.price_inr,0)) THEN 'product_price_up' ELSE 'product_price_down' END,OLD.price_usdt,NEW.price_usdt,OLD.price_inr,NEW.price_inr);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER products_reseller_notices AFTER INSERT OR UPDATE OF price_usdt,price_inr ON public.products FOR EACH ROW EXECUTE FUNCTION public.record_reseller_notice();
CREATE FUNCTION public.complete_reseller_notice(_event_id uuid, _message text, _image text) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE e public.reseller_notice_events; p public.products;
BEGIN
 SELECT * INTO e FROM public.reseller_notice_events WHERE id=_event_id FOR UPDATE;
 IF NOT FOUND OR e.processed_at IS NOT NULL THEN RETURN false; END IF;
 SELECT * INTO p FROM public.products WHERE id=e.product_id;
 IF p.shop_published AND NOT p.supplier_removed AND p.status<>'archived' THEN
  PERFORM public.bot_alert_enqueue(e.kind,e.product_id,_message,_image,'auto',now());
 END IF;
 UPDATE public.reseller_notice_events SET processed_at=now() WHERE id=_event_id;
 RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.complete_reseller_notice(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_reseller_notice(uuid,text,text) TO service_role;
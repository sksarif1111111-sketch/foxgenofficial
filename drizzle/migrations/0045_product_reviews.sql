CREATE TABLE public.product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.shop_orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, product_id)
);
GRANT ALL ON public.product_reviews TO service_role;
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
CREATE INDEX product_reviews_product_idx ON public.product_reviews (product_id);
CREATE INDEX product_reviews_profile_idx ON public.product_reviews (profile_id);

CREATE OR REPLACE FUNCTION public.product_public_stats(_product_ids uuid[])
RETURNS TABLE (product_id uuid, sold bigint, rating_avg numeric, rating_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id,
    COALESCE((SELECT sum(i.quantity) FROM shop_order_items i JOIN shop_orders o ON o.id = i.order_id
              WHERE i.product_id = p.id AND o.status = 'delivered'), 0)::bigint,
    (SELECT round(avg(r.rating)::numeric, 1) FROM product_reviews r WHERE r.product_id = p.id),
    (SELECT count(*) FROM product_reviews r WHERE r.product_id = p.id)
  FROM unnest(_product_ids) AS p(id);
$$;
REVOKE EXECUTE ON FUNCTION public.product_public_stats(uuid[]) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.product_public_stats(uuid[]) TO service_role;
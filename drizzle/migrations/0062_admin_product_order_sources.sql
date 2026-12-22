CREATE OR REPLACE FUNCTION public.admin_product_order_sources()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', s.product_id, 'channel', s.channel, 'orders', s.orders, 'units', s.units)), '[]'::jsonb)
  FROM (
    SELECT i.product_id, o.channel, count(DISTINCT o.id) AS orders, coalesce(sum(i.quantity), 0)::bigint AS units
    FROM public.shop_order_items i
    JOIN public.shop_orders o ON o.id = i.order_id
    WHERE i.product_id IS NOT NULL
      AND o.status NOT IN ('cancelled', 'expired', 'rejected')
    GROUP BY i.product_id, o.channel
  ) s
$$;

REVOKE ALL ON FUNCTION public.admin_product_order_sources() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_product_order_sources() TO service_role;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS review_pending boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.products.review_pending IS 'New reseller product waiting for the owner to publish it or keep it hidden from Admin Product management.';
CREATE INDEX IF NOT EXISTS products_review_pending_idx ON public.products (created_at) WHERE review_pending;
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS activation_method text,
  ADD COLUMN IF NOT EXISTS delivery_time text,
  ADD COLUMN IF NOT EXISTS requirements jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS activation_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS important_notes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS replacement_policy text,
  ADD COLUMN IF NOT EXISTS extra_sections jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_activation_method_check;
ALTER TABLE public.products
  ADD CONSTRAINT products_activation_method_check CHECK (
    activation_method IS NULL OR activation_method IN ('ready_made_account','own_email_activation','redeem_link','invite','license_key')
  );

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS language_code text,
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS display_currency text;
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_display_currency_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_display_currency_check CHECK (display_currency IS NULL OR display_currency IN ('INR','USD'));

CREATE TABLE public.shop_broadcast_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'manual',
  target text NOT NULL DEFAULT 'all',
  channel_chat_id text,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  coupon_id uuid REFERENCES public.shop_coupons(id) ON DELETE SET NULL,
  message text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'scheduled',
  schedule_at timestamptz NOT NULL DEFAULT now(),
  next_run_at timestamptz NOT NULL DEFAULT now(),
  repeat_interval text NOT NULL DEFAULT 'none',
  last_run_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shop_broadcast_campaigns_kind_check CHECK (kind IN ('manual','hot_offer','available','low_stock','hurry','new_product','coupon','best_seller')),
  CONSTRAINT shop_broadcast_campaigns_target_check CHECK (target IN ('all','buyers','channel')),
  CONSTRAINT shop_broadcast_campaigns_status_check CHECK (status IN ('scheduled','paused','completed')),
  CONSTRAINT shop_broadcast_campaigns_repeat_check CHECK (repeat_interval IN ('none','daily','weekly')),
  CONSTRAINT shop_broadcast_campaigns_channel_check CHECK (target <> 'channel' OR channel_chat_id IS NOT NULL)
);
GRANT ALL ON public.shop_broadcast_campaigns TO service_role;
REVOKE ALL ON public.shop_broadcast_campaigns FROM PUBLIC, anon, authenticated;
ALTER TABLE public.shop_broadcast_campaigns ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.shop_broadcast_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.shop_broadcast_campaigns(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  dedupe_key text NOT NULL UNIQUE,
  target_chat_id text NOT NULL,
  message text NOT NULL,
  scheduled_for timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shop_broadcast_deliveries_status_check CHECK (status IN ('pending','sending','sent','failed','skipped'))
);
GRANT ALL ON public.shop_broadcast_deliveries TO service_role;
REVOKE ALL ON public.shop_broadcast_deliveries FROM PUBLIC, anon, authenticated;
ALTER TABLE public.shop_broadcast_deliveries ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS shop_broadcast_campaigns_due_idx ON public.shop_broadcast_campaigns (status, next_run_at);
CREATE INDEX IF NOT EXISTS shop_broadcast_deliveries_queue_idx ON public.shop_broadcast_deliveries (status, next_attempt_at, created_at);
CREATE INDEX IF NOT EXISTS shop_broadcast_deliveries_daily_cap_idx ON public.shop_broadcast_deliveries (profile_id, status, sent_at DESC);
CREATE INDEX IF NOT EXISTS shop_broadcast_deliveries_campaign_idx ON public.shop_broadcast_deliveries (campaign_id, created_at DESC);

INSERT INTO public.app_settings (key, value, updated_at)
VALUES
  ('inr_per_usd', '100', now()),
  ('broadcast_autopilot_enabled', 'true', now()),
  ('broadcast_admin_chat_id', '', now())
ON CONFLICT (key) DO NOTHING;

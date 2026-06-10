
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS transport_modes text[] NOT NULL DEFAULT ARRAY['gasoline_car']::text[],
  ADD COLUMN IF NOT EXISTS diet_styles text[] NOT NULL DEFAULT ARRAY['medium_meat']::text[];

-- Backfill from existing single columns
UPDATE public.user_profiles SET transport_modes = ARRAY[transport]::text[] WHERE array_length(transport_modes,1) IS NULL OR transport_modes = ARRAY['gasoline_car']::text[];
UPDATE public.user_profiles SET diet_styles = ARRAY[diet]::text[] WHERE array_length(diet_styles,1) IS NULL OR diet_styles = ARRAY['medium_meat']::text[];

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  action_url text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own notifications" ON public.notifications FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX idx_notifications_user_created ON public.notifications(user_id, created_at DESC);

CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own subscriptions" ON public.push_subscriptions FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Delegation Link: public intake for non-users to submit responsibilities.
-- User gets a link; non-users submit; system creates intake for user.

CREATE TABLE IF NOT EXISTS public.delegation_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delegation_links_slug ON public.delegation_links(slug);

CREATE TABLE IF NOT EXISTS public.delegation_intakes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id UUID NOT NULL REFERENCES public.delegation_links(id) ON DELETE CASCADE,
  responsibility_text TEXT NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined'))
);

CREATE INDEX IF NOT EXISTS idx_delegation_intakes_link ON public.delegation_intakes(link_id);

ALTER TABLE public.delegation_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegation_intakes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read delegation links by slug" ON public.delegation_links
  FOR SELECT USING (true);

CREATE POLICY "Users can manage own delegation links" ON public.delegation_links
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Anyone can insert delegation intakes" ON public.delegation_intakes
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Link owners can read intakes" ON public.delegation_intakes
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.delegation_links dl WHERE dl.id = link_id AND dl.user_id = auth.uid())
  );

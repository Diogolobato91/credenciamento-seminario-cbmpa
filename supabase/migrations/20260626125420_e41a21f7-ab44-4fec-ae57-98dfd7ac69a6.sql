
CREATE TABLE public.attendees (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  checked_in BOOLEAN NOT NULL DEFAULT false,
  checked_in_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendees TO anon, authenticated;
GRANT ALL ON public.attendees TO service_role;

ALTER TABLE public.attendees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view attendees" ON public.attendees FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public can update attendees" ON public.attendees FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Public can insert attendees" ON public.attendees FOR INSERT TO anon, authenticated WITH CHECK (true);

ALTER TABLE public.attendees REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.attendees;

CREATE INDEX idx_attendees_name ON public.attendees (name);

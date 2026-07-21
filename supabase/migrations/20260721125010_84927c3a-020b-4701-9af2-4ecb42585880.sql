
CREATE TABLE public.post_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  level text NOT NULL DEFAULT 'info',
  step text NOT NULL,
  message text NOT NULL,
  details jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX post_logs_post_id_created_at_idx ON public.post_logs(post_id, created_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.post_logs TO authenticated;
GRANT ALL ON public.post_logs TO service_role;
ALTER TABLE public.post_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own post logs" ON public.post_logs FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

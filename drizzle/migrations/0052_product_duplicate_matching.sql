ALTER TABLE public.products ADD COLUMN hidden_as_duplicate boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN match_override text;
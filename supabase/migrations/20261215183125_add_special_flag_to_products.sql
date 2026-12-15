/*
# Add "special" flag to products (special/occasional lotteries)

1. Modified Tables
- `products`: new boolean column `special`, NOT NULL, DEFAULT false.
  - When true, the product represents a special/occasional lottery (draws only
    on special dates, e.g. Mega da Virada). Its sales get a separate ranking
    with a fixed 40% commission rate instead of the tiered 10/20/30%.

2. Security
- No RLS changes: the column is on an existing table already protected by
  policies; reads/writes follow the existing grants.

3. Notes
- All existing products default to `special = false` (normal lotteries).
- Idempotent: safe to re-run.
*/

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'special'
  ) THEN
    ALTER TABLE public.products ADD COLUMN special boolean NOT NULL DEFAULT false;
  END IF;
END $$;

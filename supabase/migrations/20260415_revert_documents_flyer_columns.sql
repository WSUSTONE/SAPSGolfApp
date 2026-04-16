-- Revert flyer-specific columns that were incorrectly added to the documents table.
-- These belong in the flyers table instead.

-- Drop policies that reference flyer columns first
DROP POLICY IF EXISTS "Allow public read access to active documents" ON public.documents;
DROP POLICY IF EXISTS "Allow admin full access to documents" ON public.documents;

-- Drop trigger and function
DROP TRIGGER IF EXISTS documents_updated_at ON public.documents;
DROP FUNCTION IF EXISTS update_documents_updated_at();

-- Drop flyer-specific columns
ALTER TABLE public.documents DROP COLUMN IF EXISTS description;
ALTER TABLE public.documents DROP COLUMN IF EXISTS file_name;
ALTER TABLE public.documents DROP COLUMN IF EXISTS file_path;
ALTER TABLE public.documents DROP COLUMN IF EXISTS file_type;
ALTER TABLE public.documents DROP COLUMN IF EXISTS file_size;
ALTER TABLE public.documents DROP COLUMN IF EXISTS is_active;
ALTER TABLE public.documents DROP COLUMN IF EXISTS display_order;
ALTER TABLE public.documents DROP COLUMN IF EXISTS created_at;
ALTER TABLE public.documents DROP COLUMN IF EXISTS updated_at;

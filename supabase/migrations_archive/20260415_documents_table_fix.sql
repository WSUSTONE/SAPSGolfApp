-- Fix for documents table - add missing columns if they don't exist

-- Add is_active column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'documents' AND column_name = 'is_active'
    ) THEN
        ALTER TABLE public.documents ADD COLUMN is_active BOOLEAN DEFAULT true;
    END IF;
END $$;

-- Add display_order column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'documents' AND column_name = 'display_order'
    ) THEN
        ALTER TABLE public.documents ADD COLUMN display_order INTEGER DEFAULT 0;
    END IF;
END $$;

-- Add file_size column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'documents' AND column_name = 'file_size'
    ) THEN
        ALTER TABLE public.documents ADD COLUMN file_size BIGINT;
    END IF;
END $$;

-- Add updated_at column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'documents' AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE public.documents ADD COLUMN updated_at TIMESTAMPTZ DEFAULT now();
    END IF;
END $$;

-- Ensure RLS is enabled
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

-- Drop existing policies to avoid conflicts
DROP POLICY IF EXISTS "Allow public read access to active documents" ON public.documents;
DROP POLICY IF EXISTS "Allow admin full access to documents" ON public.documents;

-- Create policies
CREATE POLICY "Allow public read access to active documents"
  ON public.documents
  FOR SELECT
  TO public
  USING (is_active = true);

CREATE POLICY "Allow admin full access to documents"
  ON public.documents
  FOR ALL
  TO authenticated
  USING (auth.jwt()->>'role' = 'admin')
  WITH CHECK (auth.jwt()->>'role' = 'admin');

-- Create or replace function for updated_at
CREATE OR REPLACE FUNCTION update_documents_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updated_at (drop if exists first)
DROP TRIGGER IF EXISTS documents_updated_at ON public.documents;
CREATE TRIGGER documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW
  EXECUTE FUNCTION update_documents_updated_at();

-- Add flyer-specific columns that were missed because CREATE TABLE IF NOT EXISTS
-- did not run on the pre-existing documents table.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'documents' AND column_name = 'description'
    ) THEN
        ALTER TABLE public.documents ADD COLUMN description TEXT;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'documents' AND column_name = 'file_name'
    ) THEN
        ALTER TABLE public.documents ADD COLUMN file_name TEXT;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'documents' AND column_name = 'file_path'
    ) THEN
        ALTER TABLE public.documents ADD COLUMN file_path TEXT;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'documents' AND column_name = 'file_type'
    ) THEN
        ALTER TABLE public.documents ADD COLUMN file_type TEXT;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'documents' AND column_name = 'created_at'
    ) THEN
        ALTER TABLE public.documents ADD COLUMN created_at TIMESTAMPTZ DEFAULT now();
    END IF;
END $$;

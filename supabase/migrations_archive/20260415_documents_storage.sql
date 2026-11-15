-- Create storage bucket for documents
-- Run this after the documents table migration

-- Create the bucket (this requires supabase_admin or service role)
-- Note: This may need to be run via Supabase Dashboard or CLI with appropriate permissions
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents', 
  'documents', 
  true, 
  10485760, -- 10MB limit
  '{
    application/pdf,
    image/jpeg,
    image/png,
    image/gif,
    application/msword,
    application/vnd.openxmlformats-officedocument.wordprocessingml.document,
    application/vnd.ms-excel,
    application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,
    text/plain
  }'
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 10485760,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage policies for documents bucket
-- Allow public read access
CREATE POLICY "Allow public read access to documents"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'documents');

-- Allow admin to upload/delete
CREATE POLICY "Allow admin to upload documents"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'documents' 
    AND auth.jwt()->>'role' = 'admin'
  );

CREATE POLICY "Allow admin to delete documents"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'documents' 
    AND auth.jwt()->>'role' = 'admin'
  );

CREATE POLICY "Allow admin to update documents"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'documents' 
    AND auth.jwt()->>'role' = 'admin'
  );

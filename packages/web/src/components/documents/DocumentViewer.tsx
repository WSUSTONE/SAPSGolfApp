import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Container, Stack, Typography } from '@mui/material';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import pdfWorkerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useSupabase } from '../../contexts/SupabaseContext';
import { useDebugLogger } from '../../contexts/DebugLoggingContext';
import {
  DOCUMENTS_BUCKET,
  DocumentMetadata,
  DocumentType,
  fetchLatestDocumentMetadata,
  formatDate,
} from '../../utils/documents';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerSrc;

interface DocumentViewerProps {
  docType: DocumentType;
  heading: string;
  intro?: ReactNode;
  emptyMessage?: string;
}

const DocumentViewer: React.FC<DocumentViewerProps> = ({ docType, heading, intro, emptyMessage }) => {
  const supabase = useSupabase();
  const logger = useDebugLogger('documents', 'DocumentViewer');
  const [documentMeta, setDocumentMeta] = useState<DocumentMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadLoading, setDownloadLoading] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1024));

  const fetchLatestDocument = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const metadata = await fetchLatestDocumentMetadata(supabase, docType);
      setDocumentMeta(metadata);

      if (!metadata) {
        setPreviewError(`No ${heading} document found.`);
      }
    } catch (fetchError: any) {
      logger('Failed to load latest document metadata', { docType, fetchError });
      setError(fetchError?.message ?? 'Failed to load document.');
    } finally {
      setLoading(false);
    }
  }, [docType, heading, supabase]);

  useEffect(() => {
    fetchLatestDocument();
  }, [fetchLatestDocument]);

  useEffect(() => {
    if (!documentMeta) {
      return;
    }

    logger('Rendering latest document', {
      docType,
      title: documentMeta.title,
      version: documentMeta.version,
      uploadedAt: formatDate(documentMeta.uploadedAt, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    });
  }, [docType, documentMeta]);

  useEffect(() => {
    const handleResize = () => {
      setViewportWidth(typeof window !== 'undefined' ? window.innerWidth : 1024);
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    let isMounted = true;

    const loadPreview = async () => {
      if (!documentMeta) {
        if (isMounted) {
          setPdfBlob(null);
          setPreviewError(null);
          setNumPages(null);
        }
        return;
      }

      setPreviewLoading(true);
      setPreviewError(null);

      try {
        const { data, error: downloadError } = await supabase
          .storage
          .from(DOCUMENTS_BUCKET)
          .download(documentMeta.storagePath);

        if (downloadError || !data) {
          throw downloadError || new Error('Unable to download preview');
        }

        if (!isMounted) {
          return;
        }

        setPdfBlob(data);
      } catch (previewErr: any) {
        if (!isMounted) {
          return;
        }
        logger('Failed to load preview', { docType, previewErr });
        setPreviewError(`Unable to load the ${heading} preview. Use the download button instead.`);
        setPdfBlob(null);
      } finally {
        if (isMounted) {
          setPreviewLoading(false);
        }
      }
    };

    loadPreview();

    return () => {
      isMounted = false;
    };
  }, [docType, documentMeta, heading, supabase]);

  const resolvedEmptyMessage = emptyMessage ?? `No ${heading} documents have been uploaded yet.`;

  const pageWidth = useMemo(() => Math.min((viewportWidth ?? 1024) * 0.9, 1100), [viewportWidth]);

  const handleDownload = useCallback(async () => {
    if (!documentMeta) return;

    setDownloadLoading(true);
    setDownloadError(null);

    try {
      const { data, error: signedUrlError } = await supabase
        .storage
        .from(DOCUMENTS_BUCKET)
        .createSignedUrl(documentMeta.storagePath, 60 * 60);

      if (signedUrlError || !data?.signedUrl) {
        throw signedUrlError || new Error('Unable to generate download link');
      }

      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (downloadErr: any) {
      logger('Download failed', { docType, downloadErr });
      setDownloadError(downloadErr?.message ?? 'Failed to download document.');
    } finally {
      setDownloadLoading(false);
    }
  }, [docType, documentMeta, supabase]);

  return (
    <Container maxWidth="lg" sx={{ py: 6 }}>
      <Stack spacing={4}>
        <Box>
          <Typography variant="h3" component="h1" gutterBottom>
            {heading}
          </Typography>
          {intro}
        </Box>

        {error && <Alert severity="error">{error}</Alert>}
        {downloadError && <Alert severity="error">{downloadError}</Alert>}
        {previewError && !loading && <Alert severity="info">{previewError}</Alert>}

        {loading ? (
          <Box display="flex" justifyContent="center" py={6}>
            <CircularProgress />
          </Box>
        ) : (
          <Stack spacing={4}>
            {documentMeta ? (
              <Stack spacing={3}>
                <Stack
                  direction={{ xs: 'column', md: 'row' }}
                  justifyContent="space-between"
                  spacing={2}
                  alignItems={{ xs: 'flex-start', md: 'center' }}
                >
                  <Button variant="contained" onClick={handleDownload} disabled={downloadLoading}>
                    {downloadLoading ? 'Preparing Download…' : 'Download PDF'}
                  </Button>
                </Stack>

                <Box sx={{ width: '100%' }}>
                  {previewLoading ? (
                    <Box display="flex" justifyContent="center" alignItems="center" minHeight={480}>
                      <CircularProgress />
                    </Box>
                  ) : pdfBlob ? (
                    <Document
                      file={pdfBlob}
                      onLoadSuccess={({ numPages }) => setNumPages(numPages)}
                      onLoadError={(previewLoadError) => {
                        logger('PDF load error', { docType, previewLoadError });
                        setPreviewError('Failed to load PDF. Please try downloading instead.');
                      }}
                      loading={
                        <Box display="flex" justifyContent="center" p={4}>
                          <CircularProgress />
                        </Box>
                      }
                    >
                      {Array.from(new Array(numPages || 0), (_, index) => (
                        <Page
                          key={`page_${index + 1}`}
                          pageNumber={index + 1}
                          renderTextLayer
                          renderAnnotationLayer
                          width={pageWidth}
                          loading={
                            <Box display="flex" justifyContent="center" p={2}>
                              <CircularProgress size={24} />
                            </Box>
                          }
                        />
                      ))}
                    </Document>
                  ) : (
                    <Box textAlign="center" py={4}>
                      <Typography variant="body1">Preview unavailable.</Typography>
                    </Box>
                  )}
                </Box>
              </Stack>
            ) : (
              <Alert severity="info">{resolvedEmptyMessage}</Alert>
            )}
          </Stack>
        )}
      </Stack>
    </Container>
  );
};

export default DocumentViewer;

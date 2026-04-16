import React, { useEffect, useState } from 'react';
import {
  Box,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Container,
  Grid,
  Skeleton,
  Typography,
} from '@mui/material';
import {
  PictureAsPdf as PdfIcon,
  Image as ImageIcon,
  InsertDriveFile as FileIcon,
  OpenInNew as OpenIcon,
} from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import { format } from 'date-fns';

interface Flyer {
  id: string;
  title: string;
  description: string | null;
  file_path: string;
  file_name: string;
  file_type: string | null;
  file_size: number | null;
  updated_at: string | null;
}

const getFileIcon = (fileType: string | null | undefined) => {
  if (fileType?.includes('pdf')) return <PdfIcon sx={{ fontSize: 48, color: 'error.main' }} />;
  if (fileType?.includes('image')) return <ImageIcon sx={{ fontSize: 48, color: 'primary.main' }} />;
  return <FileIcon sx={{ fontSize: 48, color: 'text.secondary' }} />;
};

const formatFileSize = (bytes: number | null): string => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const Flyers: React.FC = () => {
  const supabase = useSupabase();
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchFlyers = async () => {
      try {
        const { data, error } = await supabase
          .from('documents')
          .select('*')
          .eq('is_active', true)
          .order('display_order', { ascending: true })
          .order('updated_at', { ascending: false });

        if (error) throw error;
        setFlyers(data || []);
      } catch (err) {
        console.error('Failed to load flyers:', err);
        setError('Failed to load documents. Please try again later.');
      } finally {
        setLoading(false);
      }
    };

    fetchFlyers();
  }, [supabase]);

  const handleOpenFlyer = async (flyer: Flyer) => {
    try {
      const { data } = await supabase
        .storage
        .from('documents')
        .getPublicUrl(flyer.file_path);
      
      if (data?.publicUrl) {
        // Open in new tab
        window.open(data.publicUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      console.error('Failed to open flyer:', err);
    }
  };

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Typography variant="h4" gutterBottom>
          League Documents
        </Typography>
        <Grid container spacing={3}>
          {[1, 2, 3].map((i) => (
            <Grid item xs={12} sm={6} md={4} key={i}>
              <Skeleton variant="rectangular" height={200} />
            </Grid>
          ))}
        </Grid>
      </Container>
    );
  }

  if (error) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Typography color="error">{error}</Typography>
      </Container>
    );
  }

  if (flyers.length === 0) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Typography variant="h4" gutterBottom>
          League Documents
        </Typography>
        <Typography color="text.secondary">
          No documents available at this time.
        </Typography>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box mb={4}>
        <Typography variant="h4" gutterBottom>
          League Documents
        </Typography>
        <Typography variant="body1" color="text.secondary">
          View and download league flyers, announcements, and shared documents
        </Typography>
      </Box>

      <Grid container spacing={3}>
        {flyers.map((flyer) => (
          <Grid item xs={12} sm={6} md={4} key={flyer.id}>
            <Card
              sx={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                transition: 'transform 0.2s, box-shadow 0.2s',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: 4,
                },
              }}
            >
              <CardActionArea
                onClick={() => handleOpenFlyer(flyer)}
                sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}
              >
                <CardContent sx={{ flexGrow: 1, width: '100%' }}>
                  <Box
                    display="flex"
                    justifyContent="center"
                    alignItems="center"
                    mb={2}
                    height={80}
                  >
                    {getFileIcon(flyer.file_type)}
                  </Box>

                  <Typography variant="h6" gutterBottom align="center" noWrap>
                    {flyer.title}
                  </Typography>

                  {flyer.description && (
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      align="center"
                      sx={{
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {flyer.description}
                    </Typography>
                  )}

                  <Box
                    mt={2}
                    display="flex"
                    justifyContent="space-between"
                    alignItems="center"
                    flexWrap="wrap"
                    gap={1}
                  >
                    <Chip
                      size="small"
                      label={formatFileSize(flyer.file_size)}
                      variant="outlined"
                    />
                    <Typography variant="caption" color="text.secondary">
                      {flyer.updated_at ? format(new Date(flyer.updated_at), 'MMM d, yyyy') : ''}
                    </Typography>
                  </Box>

                  <Box mt={2} display="flex" alignItems="center" justifyContent="center">
                    <OpenIcon fontSize="small" color="primary" sx={{ mr: 0.5 }} />
                    <Typography variant="body2" color="primary">
                      Click to View
                    </Typography>
                  </Box>
                </CardContent>
              </CardActionArea>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Container>
  );
};

export default Flyers;

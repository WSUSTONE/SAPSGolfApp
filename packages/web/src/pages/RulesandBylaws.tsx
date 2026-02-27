import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Grid,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material';
import {
  People as PeopleIcon,
  AccountBalance as AccountBalanceIcon,
  SportsGolf as SportsGolfIcon,
  Gavel as GavelIcon,
  Description as DescriptionIcon,
} from '@mui/icons-material';
import { Link as RouterLink } from 'react-router-dom';
import { JSX, useCallback, useEffect, useMemo, useState } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';
import {
  DOCUMENTS_BUCKET,
  DocumentMetadata,
  DocumentType,
  fetchLatestDocumentMetadata,
  formatDate,
} from '../utils/documents';

const documentSections: {
  type: DocumentType;
  title: string;
  icon: JSX.Element;
  cta?: { label: string; to: string };
}[] = [
  {
    type: 'code_of_conduct',
    title: 'Code of Conduct',
    icon: <DescriptionIcon color="primary" />,
    cta: { label: 'View Page', to: '/code-of-conduct' },
  },
  {
    type: 'rules',
    title: 'League Rules',
    icon: <SportsGolfIcon color="primary" />,
    cta: { label: 'View Page', to: '/rules' },
  },
  {
    type: 'bylaws',
    title: 'League Bylaws',
    icon: <GavelIcon color="primary" />,
    cta: { label: 'View Page', to: '/bylaws' },
  },
];

const RulesandBylawsPage = () => {
  const supabase = useSupabase();
  const [documentMap, setDocumentMap] = useState<Record<DocumentType, DocumentMetadata | null>>({
    code_of_conduct: null,
    rules: null,
    bylaws: null,
  });
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState<string | null>(null);

  // Board members from DB
  const [boardMembers, setBoardMembers] = useState<{ position_title: string; is_voting: boolean; player: { name: string } | null }[]>([]);

  useEffect(() => {
    let isMounted = true;
    const loadBoard = async () => {
      try {
        const { data } = await (supabase
          .from('board_members' as any)
          .select('position_title, is_voting, player:players(name)')
          .eq('is_active', true)
          .order('display_order', { ascending: true }) as any);
        if (isMounted && data) setBoardMembers(data);
      } catch (err) {
        console.error('[RulesandBylaws] Failed to load board members', err);
      }
    };
    loadBoard();
    return () => { isMounted = false; };
  }, [supabase]);

  const boardMemberLines = useMemo(
    () => boardMembers.map((m) => {
      const name = m.player?.name || 'TBD';
      const suffix = m.is_voting ? '' : ' (non-voting)';
      return `${m.position_title}${suffix} – ${name}`;
    }),
    [boardMembers]
  );

  useEffect(() => {
    let isMounted = true;
    const loadDocuments = async () => {
      setDocumentsLoading(true);
      setDocumentsError(null);
      try {
        const results = await Promise.all(
          documentSections.map((section) => fetchLatestDocumentMetadata(supabase, section.type))
        );

        if (!isMounted) return;
        const next: Record<DocumentType, DocumentMetadata | null> = {
          code_of_conduct: null,
          rules: null,
          bylaws: null,
        };

        documentSections.forEach((section, index) => {
          next[section.type] = results[index];
        });

        setDocumentMap(next);
      } catch (err: any) {
        if (isMounted) {
          console.error('[RulesandBylaws] Failed to load documents', err);
          setDocumentsError(err?.message ?? 'Failed to load official documents');
        }
      } finally {
        if (isMounted) {
          setDocumentsLoading(false);
        }
      }
    };

    loadDocuments();

    return () => {
      isMounted = false;
    };
  }, [supabase]);

  const handleDownloadDocument = useCallback(
    async (doc: DocumentMetadata | null) => {
      if (!doc) return;

      try {
        const { data, error } = await supabase
          .storage
          .from(DOCUMENTS_BUCKET)
          .createSignedUrl(doc.storagePath, 60 * 60);

        if (error || !data?.signedUrl) {
          throw error || new Error('Unable to generate download link');
        }

        window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      } catch (err: any) {
        console.error('[RulesandBylaws] Download failed', err);
        setDocumentsError(err?.message ?? 'Failed to download document. Please try again.');
      }
    },
    [supabase]
  );

  const sectionCards = [
    {
      title: 'Board Members',
      icon: <PeopleIcon color="primary" />,
      chip: 'Leadership',
      content: (
        <List dense>
          {boardMemberLines.map((role) => (
            <ListItem key={role} disableGutters>
              <ListItemText primary={role} />
            </ListItem>
          ))}
        </List>
      ),
    },
    {
      title: 'Cost Breakdown',
      icon: <AccountBalanceIcon color="primary" />,
      chip: 'Finances',
      content: (
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            The total cost for SAPS is <strong>$680</strong>, covering dues and green fees for the 2024 season. The first payment is due <strong>2/15/24</strong>; any remaining balance is due <strong>5/15/24</strong>. Optional monthly payments of $100+ can be arranged directly with the treasurer.
          </Typography>

          <Box>
            <Typography variant="subtitle2">Primary Payment Options</Typography>
            <List dense>
              <ListItem disableGutters>
                <ListItemText primary="Checks payable to “SAPS Golf League”" secondary="Mail to: Mark Wittmeyer, 1696 NE 27th Terrace, Gresham, OR 97030" />
              </ListItem>
              <ListItem disableGutters>
                <ListItemText
                  primary="Electronic payments go to RC Mitchell (SAPS Treasurer)"
                  secondary="Email: rmitch3950@aol.com • Phone: 360-430-4306"
                />
              </ListItem>
              {/* TODO: Auto-open Venmo/PayPal/CashApp links with member info once authenticated */}
              <ListItem disableGutters>
                <ListItemText primary="Venmo" secondary="@RamaMitchell" />
              </ListItem>
              <ListItem disableGutters>
                <ListItemText primary="PayPal" secondary="rmitch3950@aol.com" />
              </ListItem>
              <ListItem disableGutters>
                <ListItemText primary="CashApp" secondary="$TeslaRama" />
              </ListItem>
            </List>
          </Box>

          <Box>
            <Typography variant="subtitle2">Optional Potgames and Tournaments</Typography>
            <List dense>
              {[
                'KP Game – $20 due 4/15/24 (divisions: flights 1-3 and 4-6)',
                'Gross/Net Pot – $100 due 4/15/24 (same flight groupings as KP)',
                'Mid-Year Tournament – approx. $140 due 6/3/23 (event date 6/8 or 6/22)',
                'Horse Race – $10 per player on Monday 6/24 after the round (teams on holes 16-18)',
                'Horse Race – $10 per player on Monday 7/8 after the round (teams on holes 16-18)',
              ].map((item) => (
                <ListItem key={item} disableGutters>
                  <ListItemText primary={item} />
                </ListItem>
              ))}
            </List>
          </Box>
        </Stack>
      ),
    },
  ];

  return (
    <Container maxWidth="lg" sx={{ py: 6 }}>
      <Stack spacing={4}>
        <Box>
          <Typography variant="h3" component="h1" gutterBottom>
            SAPS Rules & Bylaws
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Centralize leadership contacts, financial expectations, and competition rules in one place. This hub will continue to grow as new documents are approved.
          </Typography>
        </Box>

        <Grid container spacing={3}>
          {sectionCards.map((section) => (
            <Grid item xs={12} md={6} key={section.title}>
              <Card elevation={2} sx={{ height: '100%' }}>
                <CardContent>
                  <Stack spacing={2}>
                    <Stack direction="row" spacing={2} alignItems="center">
                      {section.icon}
                      <Box>
                        <Typography variant="h6" component="h2">
                          {section.title}
                        </Typography>
                        <Chip label={section.chip} size="small" color="primary" />
                      </Box>
                    </Stack>
                    {section.content}
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>

        {documentsError && (
          <Alert severity="error" onClose={() => setDocumentsError(null)}>
            {documentsError}
          </Alert>
        )}

        <Box>
          <Grid container spacing={3} sx={{ mt: 1 }}>
            {documentSections.map((section) => {
              const docMeta = documentMap[section.type];
              return (
                <Grid item xs={12} md={4} key={section.type}>
                  <Card elevation={2} sx={{ height: '100%' }}>
                    <CardContent>
                      <Stack spacing={2} sx={{ height: '100%' }}>
                        <Stack direction="row" spacing={2} alignItems="center">
                          {section.icon}
                          <Box>
                            <Typography variant="h6" component="h3">
                              {section.title}
                            </Typography>
                          </Box>
                        </Stack>

                        <Box>
                          {documentsLoading ? (
                            <Box display="flex" alignItems="center" gap={1} color="text.secondary">
                              <CircularProgress size={18} />
                              <Typography variant="body2">Loading latest version…</Typography>
                            </Box>
                          ) : docMeta ? (
                            <Stack spacing={0.5}>
                              <Typography variant="subtitle2">Latest Version</Typography>
                              <Typography variant="body2">
                                v{docMeta.version} · {docMeta.title}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                Uploaded {formatDate(docMeta.uploadedAt, { dateStyle: 'medium', timeStyle: 'short' })}
                              </Typography>
                            </Stack>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              No {section.title.toLowerCase()} has been uploaded yet.
                            </Typography>
                          )}
                        </Box>

                        <Stack direction="row" spacing={1} flexWrap="wrap">
                          {section.cta && (
                            <Button
                              component={RouterLink}
                              to={section.cta.to}
                              variant="outlined"
                              size="small"
                            >
                              {section.cta.label}
                            </Button>
                          )}
                          <Button
                            variant="contained"
                            size="small"
                            onClick={() => handleDownloadDocument(docMeta)}
                            disabled={!docMeta}
                          >
                            Download PDF
                          </Button>
                        </Stack>
                      </Stack>
                    </CardContent>
                  </Card>
                </Grid>
              );
            })}
          </Grid>
        </Box>
      </Stack>
    </Container>
  );
};

export default RulesandBylawsPage;
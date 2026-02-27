import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Linking,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { serviceFactory, supabase } from '../config/supabase';

const PLACEHOLDER_BOARD = {
  key: 'board',
  title: '👥 Board Members',
  bulletPoints: [],
};

const COST_SECTION = {
  key: 'costs',
  title: '💰 Cost Breakdown',
  description:
    'SAPS dues cover the full season: league fees, green fees, and optional pot games. Payments can be split into installments with the treasurer if needed.',
  bulletPoints: [
    'Season total: $680 (first payment 2/15, remaining 5/15)',
    'Checks: payable to "SAPS Golf League" (Mark Wittmeyer, 1696 NE 27th Terrace, Gresham, OR 97030)',
    'Electronic payments: RC Mitchell (rmitch3950@aol.com · 360-430-4306)',
    'Venmo: @RamaMitchell · PayPal: rmitch3950@aol.com · CashApp: $TeslaRama',
    'Optional Games: KP $20, Gross/Net Pot $100 (due 4/15)',
    'Mid-Year Tournament: ~$140 (due 6/3)',
    'Horse Race: $10 per player (6/24 and 7/8)',
  ],
};

const DOCUMENT_SECTIONS = [
  {
    docType: 'code_of_conduct',
    title: '📘 Code of Conduct',
    description: 'League expectations for sportsmanship, pace of play, and etiquette.',
  },
  {
    docType: 'rules',
    title: '⚖️ League Rules',
    description: 'Weekly match format, scoring, and tie-breaker policies.',
  },
  {
    docType: 'bylaws',
    title: '📜 League Bylaws',
    description: 'Governance, voting, and board responsibilities for SAPS.',
  },
];

const formatUploadedAt = (date) => {
  if (!date) return 'No upload yet';
  try {
    return new Date(date).toLocaleString();
  } catch (err) {
    return 'Unknown date';
  }
};

const RulesAndBylawsScreen = ({ navigation }) => {
  const [documents, setDocuments] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [downloadingDoc, setDownloadingDoc] = useState(null);
  const [boardBullets, setBoardBullets] = useState([]);

  // Load board members from DB
  useEffect(() => {
    let mounted = true;
    const loadBoard = async () => {
      try {
        const { data } = await supabase
          .from('board_members')
          .select('position_title, is_voting, player:players(name)')
          .eq('is_active', true)
          .order('display_order', { ascending: true });
        if (mounted && data) {
          setBoardBullets(
            data.map((m) => {
              const name = m.player?.name || 'TBD';
              const suffix = m.is_voting ? '' : ' (non-voting)';
              return `${m.position_title}${suffix} – ${name}`;
            })
          );
        }
      } catch (err) {
        console.error('[RulesAndBylaws] Failed to load board members', err);
      }
    };
    loadBoard();
    return () => { mounted = false; };
  }, []);

  const staticSections = useMemo(() => [
    { ...PLACEHOLDER_BOARD, bulletPoints: boardBullets.length > 0 ? boardBullets : PLACEHOLDER_BOARD.bulletPoints },
    COST_SECTION,
  ], [boardBullets]);

  const documentsService = useMemo(() => serviceFactory.getDocumentsService(), []);
  const docTypes = useMemo(() => DOCUMENT_SECTIONS.map((section) => section.docType), []);

  const loadDocuments = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const response = await documentsService.fetchLatestDocuments(docTypes);
        setDocuments(response || {});
      } catch (err) {
        console.error('Failed to load documents', err);
        setError('Unable to load the latest documents. Pull to refresh and try again.');
      } finally {
        if (isRefresh) {
          setRefreshing(false);
        } else {
          setLoading(false);
        }
      }
    },
    [docTypes, documentsService]
  );

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleDownload = useCallback(
    async (section) => {
      const metadata = documents?.[section.docType];
      if (!metadata) {
        Alert.alert('Unavailable', 'No uploaded document found yet.');
        return;
      }

      try {
        setDownloadingDoc(section.docType);
        const signedUrl = await documentsService.createSignedUrl(metadata.storagePath);
        if (!signedUrl) {
          Alert.alert('Download Failed', 'Unable to generate a download link. Please try again later.');
          return;
        }

        await Linking.openURL(signedUrl);
      } catch (err) {
        console.error('Download failed', err);
        Alert.alert('Download Failed', 'Something went wrong while opening the document.');
      } finally {
        setDownloadingDoc(null);
      }
    },
    [documents, documentsService]
  );

  const handleViewDetails = useCallback(
    (section) => {
      navigation.navigate('DocumentDetail', {
        docType: section.docType,
        title:
          section.title
            .replace(/^[\p{Emoji}\p{Extended_Pictographic}]+/u, '')
            .trim() || section.title,
        description: section.description,
        docMeta: documents?.[section.docType] ?? null,
      });
    },
    [documents, navigation]
  );

  const renderStaticSection = (section) => (
    <EnhancedCard key={section.key} title={section.title} elevated>
      {section.description ? (
        <Text style={styles.descriptionText}>{section.description}</Text>
      ) : null}
      {section.bulletPoints?.map((item) => (
        <View key={item} style={styles.bulletRow}>
          <Text style={styles.bulletIcon}>•</Text>
          <Text style={styles.bulletText}>{item}</Text>
        </View>
      ))}
    </EnhancedCard>
  );

  const renderDocumentSection = (section) => {
    const metadata = documents?.[section.docType];

    return (
      <EnhancedCard key={section.docType} title={section.title} elevated>
        <Text style={styles.descriptionText}>{section.description}</Text>
        <View style={styles.metaContainer}>
          <Text style={styles.metaLabel}>Latest Version</Text>
          {loading && !metadata ? (
            <Text style={styles.metaValue}>Loading…</Text>
          ) : metadata ? (
            <>
              <Text style={styles.metaValue}>
                v{metadata.version} · {metadata.title}
              </Text>
              <Text style={styles.metaCaption}>Uploaded {formatUploadedAt(metadata.uploadedAt)}</Text>
            </>
          ) : (
            <Text style={styles.metaValue}>No document uploaded yet</Text>
          )}
        </View>
        <View style={styles.buttonGroup}>
          <EnhancedButton
            title="View Details"
            variant="secondary"
            onPress={() => handleViewDetails(section)}
            fullWidth
          />
          <EnhancedButton
            title="Download PDF"
            variant="primary"
            onPress={() => handleDownload(section)}
            fullWidth
            disabled={!metadata || downloadingDoc === section.docType}
            loading={downloadingDoc === section.docType}
          />
        </View>
      </EnhancedCard>
    );
  };

  const body = (
    <ScrollView
      contentContainerStyle={CommonStyles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadDocuments(true)} />}
    >
      <View style={CommonStyles.header}>
        <View style={CommonStyles.headerContent}>
          <View style={CommonStyles.headerText}>
            <Text style={CommonStyles.headerTitle}>Rules & Bylaws</Text>
            <Text style={CommonStyles.headerSubtitle}>
              Official documents, payment details, and leadership info in one place.
            </Text>
          </View>
          <View style={{ width: 40 }} />
        </View>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {staticSections.map(renderStaticSection)}
      {DOCUMENT_SECTIONS.map(renderDocumentSection)}
    </ScrollView>
  );

  return (
    <View style={CommonStyles.container}>
      <StatusBar style="auto" />
      {loading && !refreshing && Object.keys(documents || {}).length === 0 ? (
        <LoadingSpinner text="Loading documents..." color={Colors.primary} />
      ) : (
        body
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  descriptionText: {
    fontSize: Typography.md,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  bulletIcon: {
    marginRight: 8,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  bulletText: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: Typography.md,
    lineHeight: 20,
  },
  metaContainer: {
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: 10,
    padding: Spacing.sm,
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
    backgroundColor: Colors.backgroundCard,
  },
  metaLabel: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  metaValue: {
    fontSize: Typography.md,
    color: Colors.textPrimary,
    fontWeight: '600',
    marginTop: 4,
  },
  metaCaption: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  buttonGroup: {
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  errorText: {
    color: Colors.error,
    marginBottom: Spacing.md,
    fontSize: Typography.md,
  },
});

export default RulesAndBylawsScreen;

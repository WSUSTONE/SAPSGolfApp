import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, StyleSheet, Alert, Linking, Share, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { serviceFactory } from '../config/supabase';

const formatDate = (value) => {
  if (!value) return 'Unknown';
  try {
    return new Date(value).toLocaleString();
  } catch (err) {
    return 'Unknown';
  }
};

const DocumentDetailScreen = ({ route }) => {
  const params = route?.params ?? {};
  const { docType, title, description, docMeta } = params;

  const documentsService = useMemo(() => serviceFactory.getDocumentsService(), []);
  const [metadata, setMetadata] = useState(docMeta ?? null);
  const [loading, setLoading] = useState(!docMeta);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadMetadata = useCallback(async () => {
    if (!docType) {
      setError('Missing document type.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const latest = await documentsService.fetchLatestDocument(docType);
      setMetadata(latest);
      if (!latest) {
        setError('No document uploaded yet.');
      }
    } catch (err) {
      console.error('Failed to load document metadata', err);
      setError('Unable to load the document. Pull to refresh.');
    } finally {
      setLoading(false);
    }
  }, [docType, documentsService]);

  useEffect(() => {
    if (!docMeta) {
      loadMetadata();
    }
  }, [docMeta, loadMetadata]);

  const getSignedUrl = useCallback(async () => {
    if (!metadata?.storagePath) {
      Alert.alert('Unavailable', 'No uploaded document found yet.');
      return null;
    }

    try {
      const signedUrl = await documentsService.createSignedUrl(metadata.storagePath);
      if (!signedUrl) {
        Alert.alert('Download Failed', 'Unable to generate a download link. Please try again later.');
        return null;
      }
      return signedUrl;
    } catch (err) {
      console.error('Failed to generate signed URL', err);
      Alert.alert('Download Failed', 'Something went wrong while preparing the document.');
      return null;
    }
  }, [documentsService, metadata]);

  const handleDownload = useCallback(async () => {
    if (!metadata) return;
    setDownloading(true);
    const signedUrl = await getSignedUrl();
    if (signedUrl) {
      await Linking.openURL(signedUrl);
    }
    setDownloading(false);
  }, [getSignedUrl, metadata]);

  const handleShare = useCallback(async () => {
    if (!metadata) return;
    setSharing(true);
    const signedUrl = await getSignedUrl();
    if (signedUrl) {
      try {
        await Share.share({
          title: metadata.title,
          message: `${metadata.title}\n${signedUrl}`,
        });
      } catch (err) {
        console.error('Share failed', err);
      }
    }
    setSharing(false);
  }, [getSignedUrl, metadata]);

  if (!docType) {
    return (
      <View style={CommonStyles.container}>
        <StatusBar style="auto" />
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>Missing Document</Text>
          <Text style={CommonStyles.emptyText}>We couldn't determine which document to open.</Text>
        </View>
      </View>
    );
  }

  const body = (
    <ScrollView
      contentContainerStyle={CommonStyles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadMetadata();
            setRefreshing(false);
          }}
          colors={[Colors.primary]}
          tintColor={Colors.primary}
        />
      }
    >
      <View style={CommonStyles.header}>
        <View style={CommonStyles.headerContent}>
          <View style={CommonStyles.headerText}>
            <Text style={CommonStyles.headerTitle}>{title || 'Document'}</Text>
            <Text style={CommonStyles.headerSubtitle}>{description || 'Official SAPS document.'}</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <EnhancedCard title="Document Info" elevated>
        <View style={styles.metaRow}>
          <View style={styles.metaColLeft}>
            <Text style={styles.metaLabel}>Type</Text>
            <Text style={styles.metaValue}>{docType}</Text>
          </View>
          <View style={styles.metaColRight}>
            <Text style={styles.metaLabel}>Version</Text>
            <Text style={styles.metaValue}>{metadata?.version || '—'}</Text>
          </View>
        </View>
        <View style={styles.metaRow}>
          <View style={styles.metaColFull}>
            <Text style={styles.metaLabel}>Title</Text>
            <Text style={styles.metaValue}>{metadata?.title || 'No upload yet'}</Text>
          </View>
        </View>
        <View style={styles.metaRow}>
          <View style={styles.metaColLeft}>
            <Text style={styles.metaLabel}>Uploaded</Text>
            <Text style={styles.metaValue}>{metadata?.uploadedAt ? formatDate(metadata.uploadedAt) : '—'}</Text>
          </View>
          <View style={styles.metaColRight}>
            <Text style={styles.metaLabel}>Storage Path</Text>
            <Text style={[styles.metaValue, styles.mono]} numberOfLines={2}>
              {metadata?.storagePath || '—'}
            </Text>
          </View>
        </View>
      </EnhancedCard>

      <EnhancedCard title="Actions" elevated>
        <View style={styles.buttonGroup}>
          <EnhancedButton
            title="Download PDF"
            variant="primary"
            onPress={handleDownload}
            disabled={!metadata}
            loading={downloading}
            fullWidth
          />
          <EnhancedButton
            title="Share Link"
            variant="secondary"
            onPress={handleShare}
            disabled={!metadata}
            loading={sharing}
            fullWidth
          />
          <EnhancedButton
            title="Refresh"
            variant="text"
            onPress={loadMetadata}
            fullWidth
            disabled={loading}
          />
        </View>
      </EnhancedCard>
    </ScrollView>
  );

  return (
    <View style={CommonStyles.container}>
      <StatusBar style="auto" />
      {loading && !metadata ? <LoadingSpinner text="Loading document..." color={Colors.primary} /> : body}
    </View>
  );
};

const styles = StyleSheet.create({
  errorText: {
    color: Colors.error,
    marginBottom: Spacing.md,
    fontSize: Typography.md,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.sm,
  },
  metaColLeft: {
    flex: 1,
    paddingRight: Spacing.md,
  },
  metaColRight: {
    flex: 1,
    paddingLeft: Spacing.md,
  },
  metaColFull: {
    flex: 1,
  },
  metaLabel: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  metaValue: {
    fontSize: Typography.md,
    color: Colors.textPrimary,
  },
  mono: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  buttonGroup: {
    gap: Spacing.sm,
  },
});

export default DocumentDetailScreen;

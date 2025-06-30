import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Card, useTheme } from 'react-native-paper';

/**
 * Skeleton loading component for the Dashboard screen
 * Displays placeholder shimmer effects while content is loading
 */
export default function SkeletonDashboard() {
  const theme = useTheme();
  
  return (
    <View style={styles.container}>
      {/* Player info skeleton */}
      <Card style={styles.card}>
        <View style={styles.header}>
          <View style={[styles.avatar, { backgroundColor: theme.colors.surfaceDisabled }]} />
          <View>
            <View style={[styles.titleSkeleton, { backgroundColor: theme.colors.surfaceDisabled }]} />
            <View style={[styles.subtitleSkeleton, { backgroundColor: theme.colors.surfaceDisabled }]} />
          </View>
        </View>
      </Card>
      
      {/* Team info skeleton */}
      <Card style={styles.card}>
        <View style={[styles.titleSkeleton, { backgroundColor: theme.colors.surfaceDisabled, width: '60%' }]} />
        <View style={styles.divider} />
        <View style={styles.row}>
          <View style={[styles.block, { backgroundColor: theme.colors.surfaceDisabled }]} />
          <View style={[styles.block, { backgroundColor: theme.colors.surfaceDisabled }]} />
        </View>
      </Card>
      
      {/* Next match skeleton */}
      <Card style={styles.card}>
        <View style={[styles.titleSkeleton, { backgroundColor: theme.colors.surfaceDisabled, width: '40%' }]} />
        <View style={styles.divider} />
        <View style={[styles.matchDetailSkeleton, { backgroundColor: theme.colors.surfaceDisabled }]} />
        <View style={styles.row}>
          <View style={[styles.block, { backgroundColor: theme.colors.surfaceDisabled, height: 24 }]} />
          <View style={[styles.block, { backgroundColor: theme.colors.surfaceDisabled, height: 24 }]} />
        </View>
      </Card>
      
      {/* Recent results skeleton */}
      <Card style={styles.card}>
        <View style={[styles.titleSkeleton, { backgroundColor: theme.colors.surfaceDisabled, width: '50%' }]} />
        <View style={styles.divider} />
        <View style={[styles.rowSkeleton, { backgroundColor: theme.colors.surfaceDisabled }]} />
        <View style={styles.spacer} />
        <View style={[styles.rowSkeleton, { backgroundColor: theme.colors.surfaceDisabled }]} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    gap: 16,
  },
  card: {
    padding: 16,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  titleSkeleton: {
    height: 24,
    width: 150,
    borderRadius: 4,
    marginBottom: 8,
  },
  subtitleSkeleton: {
    height: 16,
    width: 100,
    borderRadius: 4,
  },
  divider: {
    height: 1,
    backgroundColor: '#e0e0e0',
    marginVertical: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  block: {
    height: 32,
    width: '48%',
    borderRadius: 4,
  },
  matchDetailSkeleton: {
    height: 60,
    borderRadius: 4,
    marginBottom: 16,
  },
  rowSkeleton: {
    height: 24,
    borderRadius: 4,
  },
  spacer: {
    height: 16,
  },
});

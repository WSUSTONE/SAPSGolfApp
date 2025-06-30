import React, { useCallback } from 'react';
import { View, ScrollView, RefreshControl, StyleSheet } from 'react-native';
import { Text, Card, Divider, useTheme, ActivityIndicator, Button, Banner } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';
import { TeamMatch, TeamInfo } from '@saps-golf/shared';
import { useNetInfo } from '@react-native-community/netinfo';
import { useNavigation } from '@react-navigation/native';
import { useDashboardData } from '../../hooks/useMobileService';
import SkeletonDashboard from '../../components/SkeletonDashboard';

export default function DashboardScreen() {
  const navigation = useNavigation();
  const { user, player } = useAuth();
  const theme = useTheme();
  const netInfo = useNetInfo();
  
  // Use the useDashboardData hook to fetch and manage dashboard data
  const { 
    loading, 
    data: dashboardData, 
    error, 
    isFromCache, 
    warning, 
    refresh 
  } = useDashboardData(user?.id);
  
  // Extract data from dashboard response
  const playerTeam = dashboardData?.teamInfo ? {
    id: dashboardData.teamInfo.team_id,
    name: dashboardData.teamInfo.team_name,
    season_id: dashboardData.teamInfo.season_id || ''
  } : null;
  
  const nextMatch = dashboardData?.upcomingMatch ? {
    id: dashboardData.upcomingMatch.match_id,
    match_id: dashboardData.upcomingMatch.match_id,
    date: dashboardData.upcomingMatch.date,
    course_id: '',
    course_name: dashboardData.upcomingMatch.course,
    season_id: dashboardData.teamInfo?.season_id || '',
    status: 'scheduled',
    week_number: 0,
    tee_time: dashboardData.upcomingMatch.tee_time || '',
    nine_played: dashboardData.upcomingMatch.nine_played || 'front',
    team_id: dashboardData.teamInfo?.team_id || '',
    team_name: dashboardData.teamInfo?.team_name || '',
    opponent_team_id: dashboardData.upcomingMatch.opponent_id || '',
    opponent_team_name: dashboardData.upcomingMatch.opponent_team_name || ''
  } as TeamMatch : null;

  // Handle refresh with the hook's refresh function
  const onRefresh = useCallback(() => {
    refresh();
  }, [refresh]);

  // No need for useEffect to load data as the hook handles it automatically

  // Handle retry
  const handleRetry = () => {
    refresh();
  };

  // Show skeleton loader during initial loading
  if (loading) {
    return <SkeletonDashboard />;
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error}</Text>
        <Button mode="contained" onPress={handleRetry} style={styles.retryButton}>
          Retry
        </Button>
      </View>
    );
  }

  return (
    <ScrollView 
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      refreshControl={
        <RefreshControl 
          refreshing={loading} 
          onRefresh={onRefresh}
          colors={[theme.colors.primary]} 
        />
      }
    >
      {/* Show banner when data is from cache */}
      {isFromCache && (
        <Banner
          visible={true}
          icon="database"
          actions={[
            { label: 'Refresh', onPress: onRefresh }
          ]}
        >
          {warning || 'You are viewing cached data. Pull down to refresh.'}
        </Banner>
      )}
      <View style={styles.content}>
        <Card style={styles.card}>
          <Card.Title
            title="Welcome Back"
            subtitle={player?.name || 'Player'}
            left={(props) => (
              <MaterialCommunityIcons
                {...props}
                name="golf-cart"
                size={24}
                color={theme.colors.primary}
              />
            )}
          />
          
          {playerTeam && (
            <Card.Content>
              <Text variant="titleMedium">Your Team: {playerTeam.name}</Text>
            </Card.Content>
          )}

          {nextMatch && (
            <Card.Content style={styles.matchSection}>
              <Divider style={styles.divider} />
              <Text variant="titleMedium">Next Match</Text>
              <Text>vs {nextMatch.opponent_team_name}</Text>
              <Text>{new Date(nextMatch.date).toLocaleDateString()}</Text>
            </Card.Content>
          )}
        </Card>

        {/* Add more dashboard sections here */}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    padding: 16,
  },
  card: {
    marginBottom: 16,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    color: 'red',
    marginBottom: 16,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 8,
  },
  divider: {
    marginVertical: 8,
  },
  matchSection: {
    marginTop: 8,
  },
});
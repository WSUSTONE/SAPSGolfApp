import React, { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Text, Card, Divider, useTheme, ActivityIndicator, Button } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { supabaseClient } from '../../services/supabaseClient';
import { 
  MatchDetails, 
  Player, 
  ServiceFactory, 
  TeamWithPlayers,
 } from '@saps-golf/shared';

type RouteParams = {
  matchId: string;
};

export default function MatchDetailScreen({ factory }: { factory: ServiceFactory }) {
  const theme = useTheme();
  const navigation = useNavigation();
  const route = useRoute();
  const { matchId } = route.params as RouteParams;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<MatchDetails | null>(null);
  const [homeTeamPlayers, setHomeTeamPlayers] = useState<Player[]>([]);
  const [awayTeamPlayers, setAwayTeamPlayers] = useState<Player[]>([]);

  // Initialize services
  const matchService = factory.getMatchesService();
  const teamService = factory.getTeamService();

  // Load match details
  const loadMatchDetails = useCallback(async () => {
    if (!matchId) return;

    setLoading(true);
    setError(null);

    try {
      // Fetch match details
      const matchDetails = await matchService.getMatchDetails(matchId);
      if (!matchDetails) {
        throw new Error('Match not found');
      }
      setMatch(matchDetails);
    } catch (err) {
      console.error('Error loading match details:', err);
      setError(err.message || 'Failed to load match details');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  // Handle refresh
  const handleRefresh = useCallback(() => {
    loadMatchDetails();
  }, [loadMatchDetails]);

  // Initial load
  useEffect(() => {
    loadMatchDetails();
  }, [loadMatchDetails]);

  // Handle retry
  const handleRetry = () => {
    loadMatchDetails();
  };
      
}


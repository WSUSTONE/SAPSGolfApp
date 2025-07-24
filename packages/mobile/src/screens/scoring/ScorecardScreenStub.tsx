import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Card, Button } from 'react-native-paper';

// Temporary stub for ScorecardScreen without React Navigation dependencies
// This eliminates the _useLatestCallback.default compatibility error
// TODO: Phase 3 - Restore full scorecard functionality with mobile-specific features

interface ScorecardScreenStubProps {
  onBack?: () => void;
}

export default function ScorecardScreenStub({ onBack }: ScorecardScreenStubProps) {
  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <Card.Content>
          <View style={styles.header}>
            <Text style={styles.icon}>🏌️</Text>
            <Text style={styles.title}>Scorecard</Text>
          </View>
          
          <Text style={styles.subtitle}>Coming Soon in Phase 3</Text>
          
          <Text style={styles.description}>
            The mobile scorecard with offline functionality and mobile-specific 
            features will be restored in Phase 3 of the rebuild.
          </Text>
          
          <Text style={styles.features}>
            📱 Mobile-optimized scoring interface{'\n'}
            📡 Offline score entry and sync{'\n'}
            🎯 Touch-friendly hole navigation{'\n'}
            💾 Auto-save and recovery{'\n'}
            📊 Real-time score calculations
          </Text>
          
          {onBack && (
            <Button 
              mode="contained" 
              onPress={onBack}
              style={styles.backButton}
            >
              Back to Dashboard
            </Button>
          )}
        </Card.Content>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f8f5',
    padding: 16,
    justifyContent: 'center',
  },
  card: {
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  icon: {
    fontSize: 24,
    marginRight: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#356935',
  },
  subtitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#666',
  },
  description: {
    fontSize: 16,
    marginBottom: 16,
    color: '#333',
    lineHeight: 24,
  },
  features: {
    fontSize: 14,
    marginBottom: 20,
    color: '#666',
    lineHeight: 20,
  },
  backButton: {
    marginTop: 8,
  },
});

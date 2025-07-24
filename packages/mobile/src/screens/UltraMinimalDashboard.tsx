import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Card, Button } from 'react-native-paper';
import { useAuth } from '../hooks/useAuth';

// Ultra minimal dashboard - NO ServiceFactory, NO data fetching, NO complex imports
// Testing if ServiceFactory is causing the compatibility error

type AppScreen = 'dashboard' | 'team' | 'leaderboard' | 'schedule' | 'scorecard';

interface DashboardProps {
  onNavigate?: (screen: AppScreen) => void;
}

export default function UltraMinimalDashboard({ onNavigate }: DashboardProps) {
  const { user, player, logout } = useAuth();

  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.title}>🎯 Ultra Minimal Dashboard</Text>
          <Text style={styles.subtitle}>Testing without ServiceFactory</Text>
          
          <View style={styles.userInfo}>
            <Text style={styles.label}>User:</Text>
            <Text style={styles.value}>{user?.email || 'Unknown'}</Text>
            
            <Text style={styles.label}>Player:</Text>
            <Text style={styles.value}>{player?.name || 'Loading...'}</Text>
          </View>

          <Text style={styles.status}>✅ Authentication Working</Text>
          <Text style={styles.status}>✅ No ServiceFactory</Text>
          <Text style={styles.status}>✅ No Data Fetching</Text>
          <Text style={styles.status}>✅ Minimal Dependencies</Text>

          {onNavigate && (
            <View style={styles.buttonContainer}>
              <Button 
                mode="outlined" 
                onPress={() => onNavigate('team')}
                style={styles.button}
              >
                Team
              </Button>
              <Button 
                mode="outlined" 
                onPress={() => onNavigate('scorecard')}
                style={styles.button}
              >
                Scorecard
              </Button>
            </View>
          )}

          <Button 
            mode="contained" 
            onPress={logout}
            style={styles.logoutButton}
          >
            Logout
          </Button>

          <Text style={styles.debug}>
            If you see this without errors, ServiceFactory was the culprit! 🎯
          </Text>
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
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 8,
    color: '#356935',
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 20,
    color: '#666',
    fontStyle: 'italic',
  },
  userInfo: {
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  label: {
    fontSize: 14,
    fontWeight: 'bold',
    marginTop: 8,
    color: '#333',
  },
  value: {
    fontSize: 16,
    marginBottom: 4,
    color: '#666',
  },
  status: {
    fontSize: 14,
    color: '#4caf50',
    marginVertical: 2,
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 16,
    gap: 12,
  },
  button: {
    flex: 1,
  },
  logoutButton: {
    marginTop: 8,
    marginBottom: 16,
  },
  debug: {
    textAlign: 'center',
    fontSize: 12,
    color: '#888',
    fontStyle: 'italic',
  },
});

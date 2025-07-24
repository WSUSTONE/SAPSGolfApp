import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Card, Button } from 'react-native-paper';

// Test dashboard WITHOUT useAuth hook to isolate if AuthContext is causing the compatibility error

export default function NoAuthTestDashboard() {
  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.title}>🧪 No Auth Test Dashboard</Text>
          <Text style={styles.subtitle}>Testing without useAuth hook</Text>
          
          <Text style={styles.status}>✅ No useAuth hook</Text>
          <Text style={styles.status}>✅ No AuthContext</Text>
          <Text style={styles.status}>✅ No ServiceFactory</Text>
          <Text style={styles.status}>✅ Basic React Native Paper only</Text>

          <Button 
            mode="contained" 
            onPress={() => console.log('Button pressed')}
            style={styles.button}
          >
            Test Button
          </Button>

          <Text style={styles.debug}>
            If this renders without the _useLatestCallback error, 
            then AuthContext/useAuth is the culprit! 🎯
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
  status: {
    fontSize: 14,
    color: '#4caf50',
    marginVertical: 2,
  },
  button: {
    marginTop: 16,
    marginBottom: 16,
  },
  debug: {
    textAlign: 'center',
    fontSize: 12,
    color: '#888',
    fontStyle: 'italic',
    lineHeight: 16,
  },
});

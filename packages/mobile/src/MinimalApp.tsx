import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

// Minimal app component to test if the issue is with our main App or dependencies
export default function MinimalApp() {
  console.log('🧪 [MINIMAL] MinimalApp rendering...');
  
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Minimal App Test</Text>
      <Text style={styles.subtext}>If you see this, basic React Native is working</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f8f5',
    padding: 20,
  },
  text: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#356935',
    textAlign: 'center',
    marginBottom: 16,
  },
  subtext: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
});

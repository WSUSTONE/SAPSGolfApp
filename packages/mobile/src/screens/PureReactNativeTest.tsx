import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

// Pure React Native test - NO React Native Paper components
// Testing if React Native Paper is causing the _useLatestCallback compatibility error

export default function PureReactNativeTest() {
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>🎯 Pure React Native Test</Text>
        <Text style={styles.subtitle}>NO React Native Paper components</Text>
        
        <Text style={styles.status}>✅ Pure React Native only</Text>
        <Text style={styles.status}>✅ No React Native Paper</Text>
        <Text style={styles.status}>✅ No custom hooks</Text>
        <Text style={styles.status}>✅ No external dependencies</Text>

        <TouchableOpacity 
          style={styles.button}
          onPress={() => console.log('Pure React Native button pressed')}
        >
          <Text style={styles.buttonText}>Test Button</Text>
        </TouchableOpacity>

        <Text style={styles.debug}>
          If this renders without the _useLatestCallback error, 
          then React Native Paper is incompatible with React 19! 🎯
        </Text>
      </View>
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
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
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
    backgroundColor: '#356935',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 4,
    marginTop: 16,
    marginBottom: 16,
  },
  buttonText: {
    color: 'white',
    textAlign: 'center',
    fontSize: 16,
    fontWeight: 'bold',
  },
  debug: {
    textAlign: 'center',
    fontSize: 12,
    color: '#888',
    fontStyle: 'italic',
    lineHeight: 16,
  },
});

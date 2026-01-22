import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

// Minimal diagnostic app to test if React Native is working
export default function App() {
  console.log('App.js is loading...');
  
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Diagnostic Mode</Text>
      <Text style={styles.text}>If you see this, React Native is working</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  text: {
    fontSize: 18,
    marginVertical: 10,
  },
});

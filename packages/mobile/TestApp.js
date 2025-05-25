import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

// Log React version for debugging
console.log('TestApp React version:', React.version);

const TestApp = () => {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Test App</Text>
      <Text>React Version: {React.version}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5fcff',
  },
  text: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
  },
});

export default TestApp;

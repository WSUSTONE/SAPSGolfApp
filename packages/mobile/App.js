/**
 * SAPS Golf App - Minimal Version
 * This is a simplified version that avoids React version conflicts
 */

import React from 'react';
import { View, Text, StyleSheet, Button, SafeAreaView, ScrollView, ActivityIndicator } from 'react-native';

// Log React version for debugging
const reactVersion = React.version;
console.log('React version:', reactVersion);

// Create a simple class-based component that doesn't use hooks
class MinimalApp extends React.Component {
  constructor(props) {
    super(props);
    // Use class state instead of hooks
    this.state = {
      count: 0
    };
  }
  
  // Methods to update state
  incrementCount = () => {
    this.setState({ count: this.state.count + 1 });
  }
  
  decrementCount = () => {
    this.setState({ count: this.state.count - 1 });
  }
  
  render() {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>SAPS Golf App</Text>
          <Text style={styles.subtitle}>Minimal Version</Text>
        </View>
        
        <View style={styles.counterContainer}>
          <Text style={styles.counterText}>Count: {this.state.count}</Text>
          <View style={styles.buttonContainer}>
            <Button title="Increment" onPress={this.incrementCount} />
            <View style={styles.buttonSpacer} />
            <Button title="Decrement" onPress={this.decrementCount} />
          </View>
        </View>
        
        <View style={styles.infoContainer}>
          <Text style={styles.infoText}>React Version: {reactVersion}</Text>
          <Text style={styles.infoText}>This is a minimal app to test React compatibility</Text>
        </View>
        
        <ScrollView style={styles.scrollContainer}>
          <Text style={styles.scrollText}>
            This is a simplified version of the SAPS Golf App that avoids using complex components
            that might be causing React version compatibility issues.
          </Text>
        </ScrollView>
      </View>
    );
  }
}

// We'll use MinimalApp in the AppWrapper

// Simple wrapper component without hooks
class AppWrapper extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      isLoading: true,
      hasError: false,
      error: null
    };
  }

  componentDidMount() {
    // Add a small delay to ensure polyfills are loaded
    setTimeout(() => {
      console.log('Setting isLoading to false');
      this.setState({ isLoading: false });
    }, 500);
  }

  componentDidCatch(error, errorInfo) {
    // Log the error
    console.error('Error in app:', error, errorInfo);
    this.setState({
      hasError: true,
      error: error
    });
  }
  
  render() {
    const { isLoading, hasError, error } = this.state;
    
    if (isLoading) {
      return (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#0000ff" />
          <Text style={styles.loadingText}>Loading SAPS Golf App...</Text>
        </View>
      );
    }
    
    if (hasError) {
      return (
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Something went wrong</Text>
          <Text style={styles.errorText}>{error && error.toString()}</Text>
          <Button 
            title="Try Again" 
            onPress={() => this.setState({ hasError: false, isLoading: true })} 
          />
        </View>
      );
    }
    
    // Render our minimal app
    return <MinimalApp />;
  }
}

// Export the AppWrapper as the default component
export default AppWrapper;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 16
  },
  header: {
    marginBottom: 24,
    alignItems: 'center'
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 8
  },
  subtitle: {
    fontSize: 16,
    color: '#7f8c8d'
  },
  counterContainer: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2
  },
  counterText: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 16
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'center'
  },
  buttonSpacer: {
    width: 16
  },
  infoContainer: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2
  },
  infoText: {
    fontSize: 14,
    marginBottom: 8,
    color: '#34495e'
  },
  scrollContainer: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 16,
    flex: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2
  },
  scrollText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#34495e'
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5'
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#2c3e50'
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f5f5f5'
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#e74c3c',
    marginBottom: 8
  },
  errorText: {
    fontSize: 14,
    color: '#7f8c8d',
    marginBottom: 16,
    textAlign: 'center'
  }
});
  }

  componentDidMount() {
    // Add a small delay to ensure polyfills are loaded
    // Shorter delay to avoid long loading screen
    setTimeout(() => {
      console.log('Setting isLoading to false');
      this.setState({ isLoading: false });
    }, 500);
  }

  componentDidCatch(error, errorInfo) {
    // Log the error
    console.error('Error in app:', error, errorInfo);
    this.setState({
      hasError: true,
      error: error
    });
  }
  
  render() {
    const { isLoading, hasError, error } = this.state;
    
    if (isLoading) {
      return (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#0000ff" />
          <Text style={styles.text}>Loading SAPS Golf App...</Text>
        </View>
      );
    }
    
    if (hasError) {
      return (
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Something went wrong</Text>
          <Text style={styles.errorText}>{error && error.toString()}</Text>
          <Button 
            title="Try Again" 
            onPress={() => this.setState({ hasError: false, isLoading: true })} 
          />
        </View>
      );
    }
    
    // Render our minimal app
    return <MinimalApp />;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollContent: {
    padding: 16,
  },
  header: {
    marginBottom: 24,
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#7f8c8d',
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#34495e',
  },
  versionText: {
    fontSize: 16,
    color: '#3498db',
  },
  counterText: {
    fontSize: 40,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 16,
    color: '#2c3e50',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  buttonSpacer: {
    width: 16,
  },
  statusText: {
    fontSize: 16,
    marginBottom: 8,
    color: '#27ae60',
  },
  infoText: {
    fontSize: 14,
    color: '#7f8c8d',
    lineHeight: 20,
  },
  // Original styles for loading and error states
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff0f0',
    padding: 20,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ff0000',
    marginBottom: 10,
  },
  text: {
    fontSize: 16,
    marginTop: 10,
    color: '#333',
  },
  errorText: {
    fontSize: 14,
    color: '#333',
    marginBottom: 20,
    textAlign: 'center',
  },
  text: {
    marginTop: 10,
    fontSize: 16,
    color: '#333',
  },
});

export default AppWrapper;

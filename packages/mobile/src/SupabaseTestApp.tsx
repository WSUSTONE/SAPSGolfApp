import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Button, TextInput, SafeAreaView, Alert } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import 'react-native-url-polyfill/auto';
import * as Random from 'expo-random';

// Since we're not using the crypto polyfill, add this minimal polyfill
if (!globalThis.crypto) {
  globalThis.crypto = {} as any;
}
if (!globalThis.crypto.getRandomValues) {
  globalThis.crypto.getRandomValues = function getRandomValues<T extends ArrayBufferView | null>(array: T): T {
    if (array === null) return array;
    const byteLength = (array as any).byteLength || 0;
    const randomBytes = Random.getRandomBytes(byteLength);
    const typedArray = array as unknown as Uint8Array;
    for (let i = 0; i < byteLength; i++) {
      typedArray[i] = randomBytes[i];
    }
    return array;
  };
}

// Direct Supabase configuration for testing
const supabaseUrl = 'https://sqqpnlotyyootgdjzqkz.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';

// Create the Supabase client
const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false
  }
});

interface SupabaseTestAppProps {
  onSuccessfulAuth?: () => void;
}

const SupabaseTestApp: React.FC<SupabaseTestAppProps> = ({ onSuccessfulAuth }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<any>(null);
  
  // Simple sign in function
  const signIn = async () => {
    setLoading(true);
    try {
      console.log(`Attempting to sign in with email: ${email}`);
      
      // First test a simple query to ensure connectivity
      const { error: testError } = await supabase.from('players').select('count').limit(1);
      if (testError) {
        console.error('Test query error:', testError);
        Alert.alert('Connection Error', `Cannot connect to database: ${testError.message}`);
        return;
      }
      
      // Use signInWithEmail instead for more compatibility
      const { error, data: signInData } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password,
      });
      
      if (error) {
        console.error('Auth error:', error);
        Alert.alert('Error signing in', error.message);
      } else {
        const { data } = await supabase.auth.getUser();
        console.log('Auth success:', data);
        setUser(data.user);
        
        // Call the success callback immediately
        if (onSuccessfulAuth) {
          console.log('Calling onSuccessfulAuth to redirect to main app...');
          onSuccessfulAuth();
        }
        
        // Still show an alert for feedback
        Alert.alert('Success', `Signed in as ${data.user?.email}`);
      }
    } catch (e) {
      console.error('Exception during sign in:', e);
      Alert.alert('Error', e instanceof Error ? e.message : 'An unknown error occurred');
    } finally {
      setLoading(false);
    }
  };
  
  // Sign out function
  const signOut = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        Alert.alert('Error signing out', error.message);
      } else {
        setUser(null);
        Alert.alert('Success', 'Signed out successfully');
      }
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'An unknown error occurred');
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Supabase Auth Test</Text>
      
      {user ? (
        <View style={styles.userContainer}>
          <Text style={styles.userText}>Logged in as:</Text>
          <Text style={styles.emailText}>{user.email}</Text>
          <Button title="Sign Out" onPress={signOut} disabled={loading} />
        </View>
      ) : (
        <View style={styles.formContainer}>
          <TextInput
            style={styles.input}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          
          <TextInput
            style={styles.input}
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          
          <Button
            title={loading ? "Loading..." : "Sign In"}
            onPress={signIn}
            disabled={loading}
          />
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 30,
    textAlign: 'center',
  },
  formContainer: {
    width: '100%',
  },
  userContainer: {
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
  },
  userText: {
    fontSize: 16,
    marginBottom: 5,
  },
  emailText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 5,
    marginBottom: 15,
    paddingHorizontal: 10,
    backgroundColor: 'white',
  },
});

export default SupabaseTestApp;

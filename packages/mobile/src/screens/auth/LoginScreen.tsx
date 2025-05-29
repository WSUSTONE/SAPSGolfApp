import React, { useState, useEffect } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { TextInput, Button, Text, useTheme, ActivityIndicator } from 'react-native-paper';
import { useAuth } from '../../hooks/useAuth';
import { supabaseClient } from '../../services/supabaseClient';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const { signIn } = useAuth();
  const theme = useTheme();

  const handleLogin = async () => {
    // Reset errors
    setEmailError('');
    setPasswordError('');
    setGeneralError('');
    
    // Validate fields
    if (!email.trim()) {
      setEmailError('Email is required');
      return;
    }
    
    if (!password) {
      setPasswordError('Password is required');
      return;
    }
    
    // Attempt login
    setLoading(true);
    
    try {
      // Use direct Supabase authentication for better error handling
      const { error, data } = await supabaseClient.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      
      if (error) {
        console.error('Auth error:', error.message);
        if (error.message.includes('email')) {
          setEmailError(error.message);
        } else if (error.message.includes('password')) {
          setPasswordError(error.message);
        } else {
          setGeneralError(error.message);
        }
        return;
      }
      
      if (data?.user) {
        console.log('Auth success:', { user: data.user });
        
        // We'll let the AuthContext handle the navigation based on session state
      }
      
    } catch (error: any) {
      setGeneralError('Login failed. Please try again.');
      console.error('Login error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.formContainer}>
        <Text variant="headlineMedium" style={styles.title}>
          SAPS Golf App
        </Text>
        
        {generalError ? (
          <Text style={[styles.error, { color: theme.colors.error }]}>
            {generalError}
          </Text>
        ) : null}
        
        <TextInput
          label="Email"
          value={email}
          onChangeText={setEmail}
          mode="outlined"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          style={styles.input}
          disabled={loading}
          error={!!emailError}
          errorText={emailError}
        />
        
        <TextInput
          label="Password"
          value={password}
          onChangeText={setPassword}
          mode="outlined"
          secureTextEntry
          style={styles.input}
          disabled={loading}
          error={!!passwordError}
          errorText={passwordError}
          onSubmitEditing={handleLogin}
        />
        
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text style={styles.loadingText}>Logging in...</Text>
          </View>
        ) : (
          <Button 
            mode="contained" 
            onPress={handleLogin} 
            style={styles.loginButton}
            disabled={loading}
          >
            Log In
          </Button>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  formContainer: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  title: {
    textAlign: 'center',
    marginBottom: 24,
    fontWeight: 'bold',
  },
  input: {
    marginBottom: 16,
  },
  button: {
    marginTop: 8,
    paddingVertical: 8,
  },
  error: {
    marginBottom: 16,
    textAlign: 'center',
  },
});

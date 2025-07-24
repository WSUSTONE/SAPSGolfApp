import React, { useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { TextInput, Button, Text, useTheme, ActivityIndicator } from 'react-native-paper';
import { useAuth } from '../../hooks/useAuth';
import theme from '../../styles/theme';
import { spacing } from '../../styles/styleUtils';

export default function SimpleLoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { signIn } = useAuth();
  const theme = useTheme();

  const handleLogin = async () => {
    if (!email || !password) {
      setError('Please enter both email and password');
      return;
    }

    try {
      setLoading(true);
      setError('');
      
      await signIn(email, password);
      // Navigation will be handled by AppNavigator based on auth state
    } catch (err) {
      console.error('Login error:', err);
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container} 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.content}>
        <Text style={styles.title}>SAPS Golf</Text>
        <Text style={styles.subtitle}>Sign in to continue</Text>

        {error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : null}

        <TextInput
          label="Email"
          value={email}
          onChangeText={setEmail}
          mode="outlined"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          style={styles.input}
          disabled={loading}
        />

        <TextInput
          label="Password"
          value={password}
          onChangeText={setPassword}
          mode="outlined"
          secureTextEntry
          autoComplete="password"
          style={styles.input}
          disabled={loading}
        />

        <Button
          mode="contained"
          onPress={handleLogin}
          loading={loading}
          disabled={loading}
          style={styles.loginButton}
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </Button>

        <Text style={styles.debugText}>
          🎯 Clean Login - No React Navigation Dependencies
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.Colors.background,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    padding: theme.Spacing.lg,
  },
  title: {
    fontSize: theme.Typography.fontSize['2xl'],
    fontWeight: theme.Typography.fontWeight.bold,
    textAlign: 'center',
    marginBottom: theme.Spacing.sm,
    color: theme.Colors.primary,
  },
  subtitle: {
    fontSize: theme.Typography.fontSize.base,
    textAlign: 'center',
    marginBottom: theme.Spacing.xl,
    color: theme.Colors.textSecondary,
  },
  input: {
    marginBottom: theme.Spacing.base,
  },
  loginButton: {
    marginTop: theme.Spacing.base,
    paddingVertical: theme.Spacing.sm,
  },
  errorText: {
    color: theme.Colors.error,
    textAlign: 'center',
    marginBottom: theme.Spacing.base,
    fontSize: theme.Typography.fontSize.sm,
  },
  debugText: {
    textAlign: 'center',
    marginTop: theme.Spacing.lg,
    fontSize: theme.Typography.fontSize.xs,
    color: theme.Colors.textSecondary,
  },
});

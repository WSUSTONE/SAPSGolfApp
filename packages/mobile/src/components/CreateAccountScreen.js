import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { supabase } from '../config/supabase';

export default function CreateAccountScreen({ onBackToLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [sentToEmail, setSentToEmail] = useState('');
  const { signUp } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // Password validation (matches web)
  const validatePassword = (pwd) => {
    const errors = [];
    if (pwd.length < 8) errors.push('Password must be at least 8 characters');
    if (!/[A-Z]/.test(pwd)) errors.push('Password must contain at least one uppercase letter');
    if (!/[a-z]/.test(pwd)) errors.push('Password must contain at least one lowercase letter');
    if (!/[0-9]/.test(pwd)) errors.push('Password must contain at least one number');
    
    let score = 0;
    if (pwd.length >= 8) score++;
    if (pwd.length >= 12) score++;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
    if (/[0-9]/.test(pwd) && /[^A-Za-z0-9]/.test(pwd)) score++;
    
    let strength = 'weak';
    if (score >= 3) strength = 'good';
    if (score >= 4) strength = 'strong';
    if (score === 2) strength = 'fair';
    
    return { isValid: errors.length === 0, errors, score, strength };
  };

  const validateEmail = (email) => {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email) return 'Email is required';
    if (!regex.test(email)) return 'Please enter a valid email address';
    return null;
  };

  const passwordValidation = useMemo(() => validatePassword(password), [password]);
  const strengthColors = { weak: '#f44336', fair: '#ff9800', good: '#2196f3', strong: '#4caf50' };

  const validateForm = () => {
    if (!email || !password || !confirmPassword) {
      Alert.alert('Error', 'Please fill in all fields');
      return false;
    }

    const emailError = validateEmail(email);
    if (emailError) {
      Alert.alert('Error', emailError);
      return false;
    }

    if (!passwordValidation.isValid) {
      Alert.alert('Error', passwordValidation.errors[0]);
      return false;
    }

    if (password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return false;
    }

    return true;
  };

  const handleCreateAccount = async () => {
    if (!validateForm()) {
      return;
    }

    setIsLoading(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();

      // Check if email already has an auth account (matches web)
      const { data: emailStatus, error: rpcError } = await supabase.rpc('check_email_auth_status', {
        p_email: normalizedEmail
      });

      if (rpcError) {
        console.error('Failed to check email status:', rpcError);
        Alert.alert('Error', 'Unable to verify email at the moment. Please try again later.');
        setIsLoading(false);
        return;
      }

      if (emailStatus?.status === 'auth_exists') {
        Alert.alert('Error', 'An account with this email already exists. Please sign in instead.');
        setIsLoading(false);
        return;
      }

      const result = await signUp(normalizedEmail, password);

      if (result.error) {
        Alert.alert('Account Creation Error', result.error.message || 'Failed to create account. Please try again.');
      } else if (result.data?.user) {
        setSentToEmail(normalizedEmail);
        setEmailSent(true);
      }
    } catch (error) {
      Alert.alert('Error', 'An unexpected error occurred while creating your account');
      console.error('Account creation error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (emailSent) {
    return (
      <View style={[styles.container, styles.confirmContainer]}>
        <StatusBar style="auto" />
        <Text style={styles.confirmIcon}>✉️</Text>
        <Text style={styles.confirmTitle}>Check Your Email</Text>
        <Text style={styles.confirmBody}>
          We sent a confirmation link to:
        </Text>
        <Text style={styles.confirmEmail}>{sentToEmail}</Text>
        <Text style={styles.confirmInstructions}>
          Open that email and tap the confirmation link. It will open in your browser — that's expected. Once confirmed, come back to the app and sign in.
        </Text>
        <TouchableOpacity style={styles.confirmBackButton} onPress={onBackToLogin}>
          <Text style={styles.confirmBackText}>← Back to Sign In</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style="auto" />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>🏌️ Create Account</Text>
          <Text style={styles.subtitle}>Join SAPS Golf today!</Text>
        </View>

        {/* Create Account Form */}
        <View style={styles.form}>
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="Enter your email"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isLoading}
            />
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.passwordContainer}>
              <TextInput
                style={[styles.input, styles.passwordInput]}
                value={password}
                onChangeText={setPassword}
                placeholder="Enter your password (min 8 characters)"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isLoading}
              />
              <TouchableOpacity 
                style={styles.eyeButton}
                onPress={() => setShowPassword(!showPassword)}
              >
                <Text style={styles.eyeButtonText}>{showPassword ? '🙈' : '👁️'}</Text>
              </TouchableOpacity>
            </View>
            
            {/* Password Strength Meter */}
            {password.length > 0 && (
              <View style={styles.strengthContainer}>
                <View style={[styles.strengthBar, { 
                  width: `${(passwordValidation.score / 4) * 100}%`,
                  backgroundColor: strengthColors[passwordValidation.strength]
                }]} />
                <Text style={[styles.strengthText, { color: strengthColors[passwordValidation.strength] }]}
                  >Password strength: {passwordValidation.strength}</Text>
              </View>
            )}
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.label}>Confirm Password</Text>
            <View style={styles.passwordContainer}>
              <TextInput
                style={[styles.input, styles.passwordInput]}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm your password"
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isLoading}
              />
              <TouchableOpacity 
                style={styles.eyeButton}
                onPress={() => setShowConfirmPassword(!showConfirmPassword)}
              >
                <Text style={styles.eyeButtonText}>{showConfirmPassword ? '🙈' : '👁️'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.hintText}>
            After registration, you'll be asked to complete your player profile.
          </Text>

          <TouchableOpacity 
            style={[styles.createButton, isLoading && styles.disabledButton]}
            onPress={handleCreateAccount}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color={colors.textOnPrimary} />
            ) : (
              <Text style={styles.createButtonText}>
                🆕 Create Account
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.backButton}
            onPress={onBackToLogin}
            disabled={isLoading}
          >
            <Text style={styles.backButtonText}>
              ← Back to Sign In
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 18,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  form: {
    backgroundColor: colors.cardBackground,
    borderRadius: 16,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    backgroundColor: colors.backgroundSecondary,
    color: colors.textPrimary,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.backgroundSecondary,
  },
  passwordInput: {
    flex: 1,
    borderWidth: 0,
    backgroundColor: 'transparent',
  },
  eyeButton: {
    padding: 16,
  },
  eyeButtonText: {
    fontSize: 18,
  },
  strengthContainer: {
    marginTop: 8,
  },
  strengthBar: {
    height: 6,
    borderRadius: 3,
    marginBottom: 4,
  },
  strengthText: {
    fontSize: 12,
    fontWeight: '500',
  },
  hintText: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 8,
    marginBottom: 16,
  },
  createButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 16,
  },
  disabledButton: {
    backgroundColor: colors.textLight,
  },
  createButtonText: {
    color: colors.textOnPrimary,
    fontSize: 18,
    fontWeight: '600',
  },
  backButton: {
    alignItems: 'center',
    padding: 12,
  },
  backButtonText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '500',
  },
  // Confirmation screen
  confirmContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  confirmIcon: {
    fontSize: 64,
    marginBottom: 24,
  },
  confirmTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.textPrimary,
    marginBottom: 16,
    textAlign: 'center',
  },
  confirmBody: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 4,
  },
  confirmEmail: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 24,
    textAlign: 'center',
  },
  confirmInstructions: {
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 40,
  },
  confirmBackButton: {
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  confirmBackText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '600',
  },
});

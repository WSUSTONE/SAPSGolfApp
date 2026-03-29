import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../config/supabase';
import { Colors, Spacing, Typography } from '../styles/CommonStyles';

export default function DeleteAccountScreen({ navigation }) {
  const { user, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const [emailInput, setEmailInput] = useState('');
  const [loading, setLoading] = useState(false);

  const userEmail = user?.email ?? '';
  const emailMatches = emailInput.trim().toLowerCase() === userEmail.toLowerCase();

  const handleDelete = async () => {
    if (!emailMatches) return;

    setLoading(true);
    try {
      const { error } = await supabase.rpc('delete_current_user_account');
      if (error) throw error;
      await signOut();
    } catch (err) {
      console.error('Account deletion error:', err);
      setLoading(false);
      Alert.alert(
        'Deletion Failed',
        'There was a problem deleting your account. Please contact support at support@saps.wsustone.com.',
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Warning icon area */}
        <View style={styles.warningBadge}>
          <Text style={styles.warningIcon}>⚠️</Text>
        </View>

        <Text style={styles.title}>Delete Account</Text>

        <Text style={styles.body}>
          Deleting your account is <Text style={styles.bold}>permanent and cannot be undone.</Text>
        </Text>

        <View style={styles.list}>
          <Text style={styles.listItem}>✓ Your login and personal information will be removed</Text>
          <Text style={styles.listItem}>✓ Push notifications and device tokens will be cleared</Text>
          <Text style={styles.listItem}>✓ Your match history and scores will remain in league records anonymized as "Deleted Player"</Text>
        </View>

        <View style={styles.confirmBox}>
          <Text style={styles.confirmLabel}>
            Type your email address to confirm:
          </Text>
          <Text style={styles.emailHint}>{userEmail}</Text>
          <TextInput
            style={[styles.input, emailMatches && styles.inputValid]}
            value={emailInput}
            onChangeText={setEmailInput}
            placeholder="Enter your email"
            placeholderTextColor={Colors.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!loading}
          />
        </View>

        <TouchableOpacity
          style={[styles.deleteButton, (!emailMatches || loading) && styles.deleteButtonDisabled]}
          onPress={handleDelete}
          disabled={!emailMatches || loading}
        >
          {loading ? (
            <ActivityIndicator color={Colors.white} />
          ) : (
            <Text style={styles.deleteButtonText}>Delete My Account</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => navigation.goBack()}
          disabled={loading}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: Spacing.lg,
    alignItems: 'center',
  },
  warningBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FFF3CD',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
    marginTop: Spacing.lg,
  },
  warningIcon: {
    fontSize: 36,
  },
  title: {
    fontSize: Typography.xl,
    fontWeight: '700',
    color: Colors.error,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  body: {
    fontSize: Typography.md,
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: Spacing.md,
    lineHeight: 22,
  },
  bold: {
    fontWeight: '700',
  },
  list: {
    alignSelf: 'stretch',
    backgroundColor: Colors.cardBackground,
    borderRadius: 10,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  listItem: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  confirmBox: {
    alignSelf: 'stretch',
    marginBottom: Spacing.lg,
  },
  confirmLabel: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  emailHint: {
    fontSize: Typography.sm,
    color: Colors.textPrimary,
    fontWeight: '600',
    marginBottom: Spacing.sm,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: Spacing.md,
    fontSize: Typography.md,
    color: Colors.textPrimary,
    backgroundColor: Colors.cardBackground,
  },
  inputValid: {
    borderColor: Colors.error,
  },
  deleteButton: {
    alignSelf: 'stretch',
    backgroundColor: Colors.error,
    borderRadius: 8,
    padding: Spacing.md,
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  deleteButtonDisabled: {
    opacity: 0.4,
  },
  deleteButtonText: {
    color: Colors.white,
    fontSize: Typography.md,
    fontWeight: '700',
  },
  cancelButton: {
    alignSelf: 'stretch',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: Spacing.md,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: Colors.textPrimary,
    fontSize: Typography.md,
  },
});

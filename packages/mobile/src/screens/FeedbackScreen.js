import React, { useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Picker } from '@react-native-picker/picker';
import { Snackbar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CommonStyles, Colors, Spacing, Typography, BorderRadius } from '../styles/CommonStyles';
import { useMobileFeedbackSubmission } from '../hooks/useMobileFeedbackSubmission';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

const FEEDBACK_CATEGORIES = [
  { label: 'Idea', value: 'idea' },
  { label: 'Bug', value: 'bug' },
  { label: 'Praise', value: 'praise' },
  { label: 'Other', value: 'other' },
];

export default function FeedbackScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { player } = useAuth();
  const [category, setCategory] = useState('idea');
  const [message, setMessage] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [snackbarVisible, setSnackbarVisible] = useState(false);

  const { submitFeedback, isSubmitting, error, cooldownSeconds, limits, clearError } =
    useMobileFeedbackSubmission();

  const remainingChars = useMemo(() => limits.maxLength - message.length, [limits.maxLength, message]);

  const resetForm = useCallback(() => {
    setCategory('idea');
    setMessage('');
  }, []);

  const handleSubmit = useCallback(async () => {
    try {
      await submitFeedback({ 
        category, 
        message,
        playerId: isAnonymous ? null : player?.id || null,
        playerName: isAnonymous ? null : player?.name || 'Anonymous'
      });
      resetForm();
      setSnackbarVisible(true);
      if (Platform.OS === 'android') {
        ToastAndroid.show('Thanks! We received your feedback.', ToastAndroid.SHORT);
      }
    } catch (submissionError) {
      setSnackbarVisible(false);
      const messageText =
        submissionError instanceof Error
          ? submissionError.message
          : typeof submissionError === 'string'
            ? submissionError
            : 'Unable to submit feedback right now.';

      if (Platform.OS === 'android') {
        try {
          ToastAndroid.show(messageText, ToastAndroid.LONG);
        } catch (toastError) {
          console.warn('[FeedbackScreen] Failed to show toast', toastError);
        }
      }
    }
  }, [category, message, player, isAnonymous, resetForm, submitFeedback]);

  const dismissSnackbar = useCallback(() => setSnackbarVisible(false), []);

  const onChangeMessage = useCallback(
    (text) => {
      if (error) {
        clearError();
      }
      setMessage(text);
    },
    [clearError, error],
  );

  return (
    <KeyboardAvoidingView
      style={[CommonStyles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      <StatusBar style="auto" />
      <ScrollView 
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={true}
      >
        <View style={styles.header}>
          <Text style={styles.title}>We'd love your feedback</Text>
          <Text style={styles.subtitle}>
            Tell us what's working well, what isn't, or what you'd like to see next.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.anonymousRow}>
            <Text style={styles.anonymousLabel}>From:</Text>
            <Text style={styles.anonymousValue}>
              {isAnonymous ? 'Anonymous' : player?.name ? `${player.name} (Anonymous to others)` : 'Anonymous'}
            </Text>
          </View>

          {player && (
            <TouchableOpacity 
              style={styles.anonymousToggle}
              onPress={() => setIsAnonymous(!isAnonymous)}
              activeOpacity={0.7}
            >
              <View style={[styles.checkbox, isAnonymous && styles.checkboxChecked]}>
                {isAnonymous && <Text style={styles.checkmark}>✓</Text>}
              </View>
              <Text style={styles.anonymousToggleText}>Keep my identity hidden from admins</Text>
            </TouchableOpacity>
          )}

          <Text style={[styles.label, { marginTop: Spacing.lg }]}>Category</Text>
          <View style={styles.pickerWrapper}>
            <Picker
              selectedValue={category}
              onValueChange={setCategory}
              enabled={!isSubmitting}
              style={styles.picker}
              dropdownIconColor={Colors.textPrimary}
              itemStyle={Platform.OS === 'ios' ? styles.pickerItemIOS : undefined}
              mode="dropdown"
            >
              {FEEDBACK_CATEGORIES.map((option) => (
                <Picker.Item 
                  key={option.value} 
                  label={option.label} 
                  value={option.value}
                  color={Platform.OS === 'ios' ? Colors.textPrimary : undefined}
                />
              ))}
            </Picker>
          </View>

          <Text style={[styles.label, { marginTop: Spacing.lg }]}>Message</Text>
          <TextInput
            style={[styles.input, styles.messageInput]}
            multiline
            numberOfLines={5}
            placeholder="Share your thoughts…"
            textAlignVertical="top"
            value={message}
            onChangeText={onChangeMessage}
            editable={!isSubmitting}
            maxLength={limits.maxLength}
          />
          <View style={styles.helperRow}>
            <Text style={styles.helperText}>
              {remainingChars} characters left (min {limits.minLength})
            </Text>
            {cooldownSeconds > 0 ? (
              <Text style={styles.cooldownText}>Please wait {cooldownSeconds}s</Text>
            ) : null}
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <View style={styles.buttonRow}>
            <View style={styles.flexGrow}>
              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  CommonStyles.button,
                  styles.submitButton,
                  (isSubmitting ||
                    cooldownSeconds > 0 ||
                    message.trim().length < limits.minLength) && styles.buttonDisabled,
                ]}
                disabled={
                  isSubmitting || cooldownSeconds > 0 || message.trim().length < limits.minLength
                }
                onPress={handleSubmit}
              >
                <Text style={CommonStyles.buttonText}>
                  {isSubmitting ? 'Sending…' : 'Send feedback'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>

      <Snackbar
        visible={snackbarVisible}
        onDismiss={dismissSnackbar}
        duration={4_000}
        action={{
          label: 'Dismiss',
          onPress: dismissSnackbar,
        }}
      >
        Thanks! We received your feedback.
      </Snackbar>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  content: {
    padding: Spacing.screenPadding,
    paddingBottom: Spacing.huge * 2,
    gap: Spacing.lg,
    flexGrow: 1,
  },
  header: {
    gap: Spacing.sm,
  },
  title: {
    fontSize: Typography.xxl,
    fontWeight: Typography.bold,
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: Typography.md,
    color: colors.textSecondary,
    lineHeight: Typography.md * Typography.lineHeightRelaxed,
  },
  card: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.card,
    padding: Spacing.xl,
    ...CommonStyles.card,
  },
  anonymousRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  anonymousLabel: {
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: colors.textSecondary,
    marginRight: Spacing.sm,
  },
  anonymousValue: {
    fontSize: Typography.md,
    color: colors.textPrimary,
    fontWeight: Typography.medium,
  },
  anonymousToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: Colors.primary,
    marginRight: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: Colors.primary,
  },
  checkmark: {
    color: Colors.textOnPrimary,
    fontSize: 14,
    fontWeight: 'bold',
  },
  anonymousToggleText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  label: {
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: BorderRadius.input,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: Typography.md,
    color: colors.textPrimary,
    backgroundColor: colors.backgroundSecondary,
  },
  messageInput: {
    minHeight: 140,
  },
  pickerWrapper: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: BorderRadius.input,
    overflow: 'hidden',
    backgroundColor: colors.backgroundSecondary,
  },
  picker: {
    height: 56,
    marginVertical: Platform.OS === 'android' ? -4 : 0,
    color: colors.textPrimary,
  },
  pickerItemIOS: {
    fontSize: Typography.md,
    color: colors.textPrimary,
    height: 56,
  },
  helperRow: {
    marginTop: Spacing.xs,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  helperText: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
  },
  cooldownText: {
    fontSize: Typography.xs,
    color: Colors.warning,
    fontWeight: Typography.semibold,
  },
  errorText: {
    marginTop: Spacing.sm,
    color: Colors.error,
    fontSize: Typography.sm,
  },
  buttonRow: {
    marginTop: Spacing.xl,
    flexDirection: 'row',
  },
  flexGrow: {
    flex: 1,
  },
  submitButton: {
    marginVertical: 0,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonTextDisabled: {
    color: Colors.textOnPrimary,
  },
});

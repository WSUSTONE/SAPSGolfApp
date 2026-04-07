import React, { useState, useMemo } from 'react';
import { View, TextInput as RNTextInput, Text, StyleSheet, ViewStyle, TextStyle, TextInputProps } from 'react-native';
import { Colors, Typography, BorderRadius, Spacing, ComponentStyles } from '../../styles/theme';
import { useTheme } from '../../contexts/ThemeContext';
import { createTextStyle } from '../../styles/styleUtils';

interface CustomTextInputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string;
  helperText?: string;
  containerStyle?: ViewStyle;
  inputStyle?: TextStyle;
  required?: boolean;
}

export const TextInput: React.FC<CustomTextInputProps> = ({
  label,
  error,
  helperText,
  containerStyle,
  inputStyle,
  required = false,
  ...textInputProps
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const getBorderColor = () => {
    if (error) return Colors.error;
    if (isFocused) return Colors.primary;
    return colors.border;
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <Text style={styles.label}>
          {label}
          {required && <Text style={styles.required}> *</Text>}
        </Text>
      )}
      
      <RNTextInput
        style={[
          ComponentStyles.input,
          { borderColor: getBorderColor() },
          error && styles.errorInput,
          inputStyle,
        ]}
        placeholderTextColor={colors.textLight}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        {...textInputProps}
      />
      
      {error && (
        <Text style={styles.errorText}>{error}</Text>
      )}
      
      {helperText && !error && (
        <Text style={styles.helperText}>{helperText}</Text>
      )}
    </View>
  );
};

const makeStyles = (colors: any) => StyleSheet.create({
  container: {
    marginBottom: Spacing.md,
  },
  label: {
    ...createTextStyle('body', 'textPrimary'),
    color: colors.textPrimary,
    fontWeight: Typography.fontWeight.medium,
    marginBottom: Spacing.xs,
  },
  required: {
    color: Colors.error,
  },
  errorInput: {
    borderColor: Colors.error,
    borderWidth: 1,
  },
  errorText: {
    ...createTextStyle('caption', 'error'),
    marginTop: Spacing.xs,
  },
  helperText: {
    ...createTextStyle('caption', 'textSecondary'),
    color: colors.textSecondary,
    marginTop: Spacing.xs,
  },
});

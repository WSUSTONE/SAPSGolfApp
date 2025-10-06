import React from 'react';
import {
  Grid,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Switch,
  FormControlLabel,
  Button,
  Box,
  useTheme,
  useMediaQuery,
  Stack,
} from '@mui/material';

// Enhanced TextField with mobile optimizations
export interface ResponsiveTextFieldProps {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: 'text' | 'email' | 'number' | 'password' | 'tel';
  required?: boolean;
  disabled?: boolean;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  error?: boolean;
  helperText?: string;
  fullWidth?: boolean;
}

export const ResponsiveTextField: React.FC<ResponsiveTextFieldProps> = ({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  disabled = false,
  multiline = false,
  rows = 4,
  placeholder,
  error = false,
  helperText,
  fullWidth = true,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  return (
    <TextField
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      type={type}
      required={required}
      disabled={disabled}
      multiline={multiline}
      rows={multiline ? rows : undefined}
      placeholder={placeholder}
      error={error}
      helperText={helperText}
      fullWidth={fullWidth}
      variant="outlined"
      size={isMobile ? 'medium' : 'medium'}
      sx={{
        '& .MuiInputBase-root': {
          minHeight: isMobile ? '56px' : 'auto',
        },
        '& .MuiInputLabel-root': {
          fontSize: isMobile ? '1rem' : '0.875rem',
        },
      }}
    />
  );
};

// Enhanced Select with mobile optimizations
export interface ResponsiveSelectProps {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  options: { value: string | number; label: string; disabled?: boolean }[];
  required?: boolean;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;
  fullWidth?: boolean;
}

export const ResponsiveSelect: React.FC<ResponsiveSelectProps> = ({
  label,
  value,
  onChange,
  options,
  required = false,
  disabled = false,
  error = false,
  helperText,
  fullWidth = true,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  return (
    <FormControl 
      fullWidth={fullWidth} 
      error={error}
      size={isMobile ? 'medium' : 'medium'}
      sx={{
        '& .MuiInputBase-root': {
          minHeight: isMobile ? '56px' : 'auto',
        },
      }}
    >
      <InputLabel required={required}>{label}</InputLabel>
      <Select
        value={value}
        label={label}
        onChange={(e) => onChange(e.target.value as string)}
        disabled={disabled}
      >
        {options.map((option) => (
          <MenuItem 
            key={option.value} 
            value={option.value}
            disabled={option.disabled}
            sx={{
              minHeight: isMobile ? '48px' : 'auto',
              fontSize: isMobile ? '1rem' : '0.875rem',
            }}
          >
            {option.label}
          </MenuItem>
        ))}
      </Select>
      {helperText && (
        <Box sx={{ mt: 0.5, fontSize: '0.75rem', color: error ? 'error.main' : 'text.secondary' }}>
          {helperText}
        </Box>
      )}
    </FormControl>
  );
};

// Enhanced Switch with mobile optimizations
export interface ResponsiveSwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  color?: 'primary' | 'secondary' | 'success' | 'warning' | 'error';
}

export const ResponsiveSwitch: React.FC<ResponsiveSwitchProps> = ({
  label,
  checked,
  onChange,
  disabled = false,
  color = 'primary',
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  return (
    <FormControlLabel
      control={
        <Switch
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
          color={color}
          size={isMobile ? 'medium' : 'medium'}
        />
      }
      label={label}
      sx={{
        '& .MuiFormControlLabel-label': {
          fontSize: isMobile ? '1rem' : '0.875rem',
        },
        '& .MuiSwitch-root': {
          minWidth: isMobile ? '58px' : 'auto',
          minHeight: isMobile ? '38px' : 'auto',
        },
      }}
    />
  );
};

// Form action buttons with mobile optimizations
export interface FormActionsProps {
  onCancel: () => void;
  onSubmit: () => void;
  submitLabel?: string;
  cancelLabel?: string;
  submitDisabled?: boolean;
  loading?: boolean;
}

export const FormActions: React.FC<FormActionsProps> = ({
  onCancel,
  onSubmit,
  submitLabel = 'Save',
  cancelLabel = 'Cancel',
  submitDisabled = false,
  loading = false,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  if (isMobile) {
    return (
      <Stack spacing={2} sx={{ width: '100%' }}>
        <Button
          variant="contained"
          color="primary"
          onClick={onSubmit}
          disabled={submitDisabled || loading}
          size="large"
          sx={{ minHeight: '48px' }}
        >
          {loading ? 'Saving...' : submitLabel}
        </Button>
        <Button
          variant="outlined"
          onClick={onCancel}
          disabled={loading}
          size="large"
          sx={{ minHeight: '48px' }}
        >
          {cancelLabel}
        </Button>
      </Stack>
    );
  }

  return (
    <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
      <Button
        variant="outlined"
        onClick={onCancel}
        disabled={loading}
      >
        {cancelLabel}
      </Button>
      <Button
        variant="contained"
        color="primary"
        onClick={onSubmit}
        disabled={submitDisabled || loading}
      >
        {loading ? 'Saving...' : submitLabel}
      </Button>
    </Box>
  );
};

// Responsive form grid that stacks on mobile
export interface ResponsiveFormGridProps {
  children: React.ReactNode;
  spacing?: number;
}

export const ResponsiveFormGrid: React.FC<ResponsiveFormGridProps> = ({
  children,
  spacing = 2,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  return (
    <Grid container spacing={isMobile ? spacing + 1 : spacing}>
      {React.Children.map(children, (child) => {
        if (React.isValidElement(child) && child.type === Grid) {
          // Force xs=12 on mobile for all Grid items
          const childProps = child.props as any;
          return React.cloneElement(child, {
            ...childProps,
            xs: isMobile ? 12 : childProps.xs,
          });
        }
        return child;
      })}
    </Grid>
  );
};

export default {
  ResponsiveTextField,
  ResponsiveSelect,
  ResponsiveSwitch,
  FormActions,
  ResponsiveFormGrid,
};

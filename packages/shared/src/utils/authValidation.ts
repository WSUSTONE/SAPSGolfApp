// Shared auth validation utilities used by web and mobile

export interface EmailAuthStatus {
  auth_exists: boolean;
  player_exists: boolean;
  player_id: string | null;
  player_name: string | null;
  is_claimed: boolean;
  status: 'auth_exists' | 'unclaimed_player' | 'no_record';
}

export interface PasswordValidationResult {
  isValid: boolean;
  errors: string[];
  strength: 'weak' | 'fair' | 'good' | 'strong';
  score: number; // 0-4
}

const PASSWORD_MIN_LENGTH = 8;

export function validatePassword(password: string): PasswordValidationResult {
  const errors: string[] = [];
  let score = 0;

  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
  } else {
    score += 1;
  }

  if (password.length >= 12) {
    score += 1;
  }

  if (/[A-Z]/.test(password)) {
    score += 1;
  } else {
    errors.push('Add an uppercase letter');
  }

  if (/[0-9]/.test(password)) {
    score += 1;
  } else {
    errors.push('Add a number');
  }

  // Bonus: special character (not required, but strengthens)
  if (/[^A-Za-z0-9]/.test(password)) {
    score = Math.min(score + 1, 4);
  }

  const strength: PasswordValidationResult['strength'] =
    score <= 1 ? 'weak' : score === 2 ? 'fair' : score === 3 ? 'good' : 'strong';

  return {
    isValid: password.length >= PASSWORD_MIN_LENGTH,
    errors,
    strength,
    score: Math.min(score, 4),
  };
}

export function validatePasswordMatch(password: string, confirmPassword: string): string | null {
  if (password !== confirmPassword) {
    return 'Passwords do not match';
  }
  return null;
}

export function validateEmail(email: string): string | null {
  if (!email) return 'Email is required';
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) {
    return 'Please enter a valid email address';
  }
  return null;
}

export const PASSWORD_MIN = PASSWORD_MIN_LENGTH;

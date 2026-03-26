import {
  validatePassword,
  validatePasswordMatch,
  validateEmail,
  PASSWORD_MIN,
} from '../utils/authValidation';

describe('authValidation', () => {
  describe('validatePassword', () => {
    it('should reject passwords shorter than minimum length', () => {
      const result = validatePassword('Ab1');
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain(`Password must be at least ${PASSWORD_MIN} characters`);
    });

    it('should accept passwords at minimum length', () => {
      const result = validatePassword('Abcdefg1');
      expect(result.isValid).toBe(true);
    });

    it('should flag missing uppercase letter', () => {
      const result = validatePassword('abcdefg1');
      expect(result.errors).toContain('Add an uppercase letter');
    });

    it('should flag missing number', () => {
      const result = validatePassword('Abcdefgh');
      expect(result.errors).toContain('Add a number');
    });

    it('should rate weak passwords correctly', () => {
      const result = validatePassword('abc');
      expect(result.strength).toBe('weak');
      expect(result.score).toBeLessThanOrEqual(1);
    });

    it('should rate strong passwords correctly', () => {
      const result = validatePassword('MyStr0ng!Pass');
      expect(result.strength).toBe('strong');
      expect(result.score).toBe(4);
    });

    it('should give bonus for length >= 12', () => {
      const short = validatePassword('Ab1cdefg');  // 8 chars
      const long = validatePassword('Ab1cdefghijk'); // 12 chars
      expect(long.score).toBeGreaterThan(short.score);
    });

    it('should give bonus for special characters', () => {
      const without = validatePassword('Abcdefg1');
      const withSpecial = validatePassword('Abcdefg1!');
      expect(withSpecial.score).toBeGreaterThanOrEqual(without.score);
    });

    it('should cap score at 4', () => {
      const result = validatePassword('MyStr0ng!Password123');
      expect(result.score).toBeLessThanOrEqual(4);
    });
  });

  describe('validatePasswordMatch', () => {
    it('should return null when passwords match', () => {
      expect(validatePasswordMatch('password123', 'password123')).toBeNull();
    });

    it('should return error when passwords do not match', () => {
      expect(validatePasswordMatch('password123', 'password456')).toBe('Passwords do not match');
    });

    it('should be case-sensitive', () => {
      expect(validatePasswordMatch('Password', 'password')).toBe('Passwords do not match');
    });
  });

  describe('validateEmail', () => {
    it('should return error for empty email', () => {
      expect(validateEmail('')).toBe('Email is required');
    });

    it('should return null for valid email', () => {
      expect(validateEmail('user@example.com')).toBeNull();
    });

    it('should reject email without @', () => {
      expect(validateEmail('userexample.com')).toBe('Please enter a valid email address');
    });

    it('should reject email without domain', () => {
      expect(validateEmail('user@')).toBe('Please enter a valid email address');
    });

    it('should reject email without TLD', () => {
      expect(validateEmail('user@example')).toBe('Please enter a valid email address');
    });

    it('should handle email with spaces (trimmed internally)', () => {
      expect(validateEmail(' user@example.com ')).toBeNull();
    });

    it('should reject email with spaces in the middle', () => {
      expect(validateEmail('user @example.com')).toBe('Please enter a valid email address');
    });
  });
});

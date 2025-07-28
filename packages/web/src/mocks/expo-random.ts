// Mock for expo-random in web builds
// This prevents Expo modules from being processed by Vite

export function getRandomBytes(length: number): Uint8Array {
  // Use Web Crypto API for secure random bytes
  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    return window.crypto.getRandomValues(new Uint8Array(length));
  }
  
  // Fallback to Math.random (less secure but works)
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

export function getRandomBytesAsync(length: number): Promise<Uint8Array> {
  return Promise.resolve(getRandomBytes(length));
}

// Default export for compatibility
export default {
  getRandomBytes,
  getRandomBytesAsync,
};

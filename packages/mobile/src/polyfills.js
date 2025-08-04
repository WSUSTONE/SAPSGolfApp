/**
 * Minimal essential polyfills for React Native + Supabase
 * Enhanced with property descriptor safety measures
 */

// Safe property setter to avoid descriptor conflicts
function safeSetProperty(obj, prop, value) {
  try {
    // Check if property already exists and is the same
    if (obj[prop] === value) {
      return true;
    }
    
    // Try to set the property safely
    if (!(prop in obj)) {
      obj[prop] = value;
      return true;
    }
    
    // Property exists, check if it's writable
    const descriptor = Object.getOwnPropertyDescriptor(obj, prop);
    if (descriptor && descriptor.writable !== false) {
      obj[prop] = value;
      return true;
    }
    
    return false;
  } catch (error) {
    return false;
  }
}

// Hermes-compatible polyfills with safe property handling
// Avoid property descriptor conflicts by checking writability first

function safeDefineProperty(obj, prop, descriptor) {
  try {
    const existing = Object.getOwnPropertyDescriptor(obj, prop);
    if (existing && !existing.configurable) {
      console.warn(`[POLYFILLS] Skipping ${prop} - property not configurable`);
      return false;
    }
    Object.defineProperty(obj, prop, descriptor);
    return true;
  } catch (e) {
    console.warn(`[POLYFILLS] Failed to define ${prop}:`, e.message);
    return false;
  }
}

function safeAssign(obj, prop, value) {
  try {
    const existing = Object.getOwnPropertyDescriptor(obj, prop);
    if (existing && !existing.writable && !existing.set) {
      console.warn(`[POLYFILLS] Skipping ${prop} - property not writable`);
      return false;
    }
    obj[prop] = value;
    return true;
  } catch (e) {
    console.warn(`[POLYFILLS] Failed to assign ${prop}:`, e.message);
    return false;
  }
}

// Only the most critical polyfill for crypto
import 'react-native-get-random-values';

// Essential global setup with safety
if (typeof global.self === 'undefined') {
  safeSetProperty(global, 'self', global);
}

// Global object polyfill - Hermes-safe approach
if (typeof global === 'undefined') {
  if (typeof globalThis !== 'undefined') {
    safeDefineProperty(globalThis, 'global', {
      value: globalThis,
      writable: false,
      enumerable: false,
      configurable: true
    });
  }
}

// Base64 - only if missing, with safety
if (!global.btoa || !global.atob) {
  try {
    const { decode, encode } = require('base-64');
    if (!global.btoa) safeSetProperty(global, 'btoa', encode);
    if (!global.atob) safeSetProperty(global, 'atob', decode);
  } catch (e) {
    console.warn('Base64 polyfill failed:', e.message);
  }
}

// Buffer polyfill - essential for crypto operations
if (typeof global !== 'undefined' && typeof global.Buffer === 'undefined') {
  try {
    const Buffer = require('buffer').Buffer;
    safeAssign(global, 'Buffer', Buffer);
  } catch (e) {
    console.warn('[POLYFILLS] Buffer polyfill failed:', e.message);
  }
}

// Process polyfill - essential for environment variables
if (typeof global !== 'undefined' && typeof global.process === 'undefined') {
  try {
    const process = require('process');
    safeAssign(global, 'process', process);
  } catch (e) {
    console.warn('[POLYFILLS] Process polyfill failed:', e.message);
  }
}

// URL polyfill - essential for Supabase
try {
  require('react-native-url-polyfill/auto');
} catch (e) {
  console.warn('URL polyfill failed:', e.message);
}

console.log('✅ [POLYFILLS] Hermes-compatible polyfills loaded successfully');

/**
 * Essential polyfills for Supabase to work in React Native
 * 
 * This file needs to be imported before any Supabase-related code
 */

// The most critical polyfill for Supabase auth
import 'react-native-get-random-values';

// We don't want to override fetch - that was causing an infinite loop
// Just ensure global variables are correctly set up
if (typeof global.fetch !== 'function') {
  console.warn('fetch is not defined - this is unexpected');
}

// Make sure global is defined
if (typeof global.self === 'undefined') {
  global.self = global;
}

// Base64 handling
import { decode, encode } from 'base-64';
if (!global.btoa) {
  global.btoa = encode;
}
if (!global.atob) {
  global.atob = decode;
}

// Text encoder polyfills (needed for encoding)
if (typeof TextEncoder === 'undefined') {
  global.TextEncoder = function TextEncoder() {};
  global.TextEncoder.prototype.encode = function encode(str) {
    const encoded = unescape(encodeURIComponent(str));
    const length = encoded.length;
    const bytes = new Uint8Array(length);
    for (let i = 0; i < length; i++) {
      bytes[i] = encoded.charCodeAt(i);
    }
    return bytes;
  };
}

if (typeof TextDecoder === 'undefined') {
  global.TextDecoder = function TextDecoder() {};
  global.TextDecoder.prototype.decode = function decode(bytes) {
    let str = '';
    const length = bytes.length || bytes.byteLength;
    const array = bytes.buffer ? new Uint8Array(bytes.buffer) : bytes;
    for (let i = 0; i < length; i++) {
      str += String.fromCharCode(array[i]);
    }
    return decodeURIComponent(escape(str));
  };
}

// URL polyfill
import 'react-native-url-polyfill/auto';

// WebSocket polyfill if needed
if (!global.WebSocket) {
  try {
    global.WebSocket = require('react-native-websocket').default;
  } catch (e) {
    console.warn('WebSocket polyfill not installed');
  }
}

// XMLHttpRequest is used as fallback for fetch
if (!global.XMLHttpRequest) {
  try {
    global.XMLHttpRequest = require('xmlhttprequest').XMLHttpRequest;
  } catch (e) {
    console.warn('XMLHttpRequest polyfill not installed');
  }
}

console.log('Supabase polyfills loaded successfully');


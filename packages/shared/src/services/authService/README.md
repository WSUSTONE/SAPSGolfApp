# Platform-Specific Auth Service

This directory contains a platform-specific implementation pattern for the auth service that works across web and React Native environments.

## Structure

- **types.ts** - Contains shared types and interfaces used by both implementations
- **implementation.web.ts** - Web-specific implementation using browser APIs
- **implementation.native.ts** - React Native implementation using AsyncStorage and polyfills
- **implementation.ts** - Resolver file that exports the correct implementation based on platform
- **index.ts** - Barrel file that creates and exports the auth service instance

## How It Works

1. The bundler (Vite for web, Metro for native) automatically resolves imports based on platform
2. When importing `./implementation`, it resolves to:
   - `./implementation.web.ts` in web builds
   - `./implementation.native.ts` in native builds
3. The shared code has no direct dependency on React Native in web builds

## Usage

```typescript
import { authService, supabase } from '@saps-golf/shared/services/authService';

// Use authService methods
const result = await authService.signInWithEmailAndPassword(email, password);
```

## Extending This Pattern

To create more platform-specific services:

1. Create a directory with the service name
2. Add `types.ts` with shared interfaces
3. Create `implementation.web.ts` and `implementation.native.ts`
4. Add `implementation.ts` resolver and `index.ts` barrel file
5. Update Vite config if needed for new platform-specific modules

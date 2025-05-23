# @saps-golf/shared

This package contains shared code, types, and utilities that are used by both the web and mobile applications in the SAPS Golf App monorepo.

## Overview

The shared package is designed to provide consistent types, business logic, and data access patterns across all platforms.

## Usage

### In Web Application

```typescript
// Import types
import { Match, Player, Team } from '@saps-golf/shared';

// Import Supabase client factory
import { createSupabaseClient } from '@saps-golf/shared';

// Create a web-specific implementation
import { createClient } from './webSupabaseClient';
```

### In Mobile Application

```typescript
// Import types
import { Match, Player, Team } from '@saps-golf/shared';

// Import Supabase client factory
import { createSupabaseClient } from '@saps-golf/shared';

// Create a mobile-specific implementation
import { createClient } from './mobileSupabaseClient';
```

## Structure

- `/types` - Shared TypeScript interfaces and types
- `/services` - Shared service abstractions
- `/utils` - Shared utility functions

## Development

To build the shared package:

```bash
cd packages/shared
yarn build
```

To watch for changes during development:

```bash
cd packages/shared
yarn watch
```

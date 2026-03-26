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


## handy sql functions:

-- Example: Populating a match where positions 1, 2, 3 play the front nine
SELECT populate_player_matches('match-uuid-here', ARRAY[1, 2, 3]);

-- Example: Week 1-2 logic (positions 1-3 front, 4-6 back)
SELECT populate_player_matches('match-uuid-here', ARRAY[1, 2, 3]);

-- Example: Week 3-4 logic (positions 4-6 front, 1-3 back)
SELECT populate_player_matches('match-uuid-here', ARRAY[4, 5, 6]);
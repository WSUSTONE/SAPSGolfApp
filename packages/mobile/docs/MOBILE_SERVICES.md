# SAPS Golf Mobile App - Mobile-Specific Services Documentation

## Overview

This document outlines the mobile-specific services that remain in the mobile package after the ServiceFactory integration. These services handle mobile-only concerns and are not candidates for the shared package.

## Architecture After ServiceFactory Integration

```
Mobile App Architecture:
├── Shared Services (via ServiceFactory)
│   ├── DashboardService
│   ├── MatchesService  
│   ├── LeaderboardService
│   ├── TeamService
│   ├── PlayerRepository
│   └── ... (all business logic)
│
└── Mobile-Specific Services
    ├── CacheService (AsyncStorage caching)
    ├── NetworkService (connectivity management)
    ├── OfflineStorage (offline data persistence)
    ├── MobileService (wrapper with caching)
    └── Notifications (push/local notifications)
```

## Mobile-Specific Services

### 1. CacheService (`cacheService.ts`)

**Purpose**: Provides AsyncStorage-based caching for mobile performance optimization.

**Key Features**:
- Time-based cache expiration (TTL)
- Automatic cleanup of expired entries
- `getOrFetch()` pattern for cache-first data loading
- Mobile-optimized storage using React Native AsyncStorage

**Usage**:
```typescript
import { CacheService } from '../services/cacheService';

const cache = new CacheService();

// Cache data with 10-minute TTL
await cache.set('player_data', playerData, 10 * 60 * 1000);

// Get cached data or fetch if expired
const data = await cache.getOrFetch('player_data', 
  () => fetchPlayerData(), 
  10 * 60 * 1000
);
```

**Why Mobile-Only**: Uses React Native's AsyncStorage API, which is not available in web environments.

### 2. NetworkService (`networkService.ts`)

**Purpose**: Manages network connectivity status and provides React Native hooks for network state.

**Key Features**:
- `useNetworkStatus()` hook for real-time connectivity monitoring
- Network state change listeners
- Internet reachability detection
- Offline/online status management

**Usage**:
```typescript
import { useNetworkStatus } from '../services/networkService';

function MyComponent() {
  const { isConnected, isInternetReachable } = useNetworkStatus();
  
  if (!isConnected) {
    return <OfflineMessage />;
  }
  // ... rest of component
}
```

**Why Mobile-Only**: Uses React Native's NetInfo library and React Native-specific hooks pattern.

### 3. OfflineStorage (`offlineStorage.ts`)

**Purpose**: Handles offline data persistence for scores, match data, and player information.

**Key Features**:
- Pending score storage for offline score entry
- Match data caching for offline viewing
- Player data persistence
- Sync queue management for when connectivity returns

**Usage**:
```typescript
import { savePendingScores, getAllPendingScores } from '../services/offlineStorage';

// Save scores when offline
await savePendingScores(matchId, pendingScores);

// Sync when back online
const allPending = await getAllPendingScores();
// ... sync logic
```

**Why Mobile-Only**: Uses AsyncStorage and handles mobile-specific offline scenarios.

### 4. MobileService (`mobileServices.ts`)

**Purpose**: Wrapper service that adds mobile-specific caching and offline support to shared services.

**Key Features**:
- Integrates with ServiceFactory for shared service access
- Adds caching layer on top of shared services
- Handles offline/online state management
- Provides mobile-optimized response format

**Usage**:
```typescript
import { getMobileService } from '../hooks/useMobileService';

const mobileService = getMobileService();
const dashboardData = await mobileService.getPlayerDashboardData(playerId);
// Returns cached data if offline, fresh data if online
```

**Why Mobile-Only**: Provides mobile-specific optimizations (caching, offline handling) while delegating business logic to shared services.

### 5. Notifications (`notifications/`)

**Purpose**: Handles push notifications and local notifications for mobile app.

**Key Features**:
- Push notification registration
- Local notification scheduling
- Notification permission management
- Deep linking from notifications

**Why Mobile-Only**: Uses React Native notification libraries and mobile-specific notification APIs.

## Integration with Shared Services

The mobile app now follows this pattern:

1. **Business Logic**: Handled by shared services via ServiceFactory
2. **Mobile Optimizations**: Added by mobile-specific services
3. **UI State Management**: Handled by mobile hooks that combine both

### Example: Dashboard Data Flow

```typescript
// Mobile Hook (useMobileService.ts)
export function useDashboardData(playerId: string) {
  const serviceFactory = getServiceFactory();           // Shared
  const dashboardService = serviceFactory.getDashboardService(); // Shared
  const mobileService = getMobileService();             // Mobile wrapper
  
  // Mobile service adds caching to shared service
  const data = await mobileService.getPlayerDashboardData(playerId);
  return data;
}
```

## Migration Benefits

After ServiceFactory integration:

✅ **Eliminated Duplication**: Business logic now shared between web and mobile
✅ **Consistent Data**: Same data access patterns across platforms  
✅ **Easier Maintenance**: Changes to shared services benefit both platforms
✅ **Mobile Optimizations Preserved**: Caching, offline, and mobile UX intact
✅ **Future-Proof**: New shared services automatically available to mobile

## Development Guidelines

### When to Add to Shared Package:
- Business logic that applies to both web and mobile
- Data transformation and validation logic
- API integration and database queries
- Authentication and authorization logic

### When to Keep in Mobile Package:
- Platform-specific UI optimizations
- Mobile-specific storage (AsyncStorage)
- Network connectivity management
- Push notifications and mobile-specific features
- React Native-specific hooks and utilities

## File Structure

```
packages/mobile/src/services/
├── cacheService.ts          # Mobile caching (AsyncStorage)
├── networkService.ts        # Network connectivity hooks
├── offlineStorage.ts        # Offline data persistence
├── mobileServices.ts        # Mobile wrapper for shared services
├── notifications/           # Push/local notifications
├── supabaseClient.ts        # Mobile Supabase client config
└── api.ts                   # Mobile-specific API utilities
```

## Testing Strategy

- **Shared Services**: Tested in shared package
- **Mobile Services**: Focus on mobile-specific functionality
  - Cache expiration and cleanup
  - Offline/online state transitions
  - AsyncStorage operations
  - Network connectivity changes

This architecture provides the best of both worlds: shared business logic with mobile-specific optimizations.

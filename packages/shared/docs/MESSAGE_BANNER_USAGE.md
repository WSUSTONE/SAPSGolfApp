# Message Banner Component Usage

The Message Banner component provides a dismissible notification banner for both web and mobile applications. Users can close/hide the banner, and the dismissal can be persisted across sessions.

## Features

- ✅ Closeable/dismissible by user
- ✅ Persistent dismissal (remembers user closed it)
- ✅ Auto-hide after duration (optional)
- ✅ Multiple severity levels (info, success, warning, error)
- ✅ Smooth animations
- ✅ Consistent API across web and mobile

---

## Web Usage

### Import

```tsx
import MessageBanner from '../components/MessageBanner';
```

### Basic Example

```tsx
<MessageBanner
  message="Welcome to SAPS Golf! Check out the new features."
  severity="info"
/>
```

### With Persistent Dismissal

```tsx
<MessageBanner
  message="Important: Season signup is now open!"
  severity="warning"
  storageKey="season-signup-2025"
/>
```

When `storageKey` is provided, the banner dismissal is saved to `localStorage` and won't show again even after page refresh.

### With Auto-Hide

```tsx
<MessageBanner
  message="Your profile has been updated successfully!"
  severity="success"
  autoHideDuration={5000} // Hide after 5 seconds
/>
```

### Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `message` | `string` | *required* | The message to display |
| `severity` | `'error' \| 'warning' \| 'info' \| 'success'` | `'info'` | Banner style/color |
| `storageKey` | `string` | `undefined` | Key to persist dismissal in localStorage |
| `autoHideDuration` | `number` | `undefined` | Auto-hide after X milliseconds |

### Integration Example (Web Layout)

Add to your Layout component:

```tsx
// src/components/Layout.tsx
import MessageBanner from './MessageBanner';

export default function Layout({ children }) {
  return (
    <Box>
      <AppBar>...</AppBar>
      
      {/* Add banner here */}
      <MessageBanner
        message="New feature: You can now view tournament brackets!"
        severity="info"
        storageKey="tournament-brackets-announcement"
      />
      
      <Box component="main">
        {children}
      </Box>
    </Box>
  );
}
```

---

## Mobile Usage

### Import

```javascript
import MessageBanner from '../components/MessageBanner';
```

### Basic Example

```jsx
<MessageBanner
  message="Welcome to SAPS Golf! Check out the new features."
  severity="info"
/>
```

### With Persistent Dismissal

```jsx
<MessageBanner
  message="Important: Season signup is now open!"
  severity="warning"
  storageKey="season-signup-2025"
/>
```

When `storageKey` is provided, the banner dismissal is saved to `AsyncStorage` and won't show again even after app restart.

### With Auto-Hide and Callback

```jsx
<MessageBanner
  message="Your profile has been updated successfully!"
  severity="success"
  autoHideDuration={5000}
  onClose={() => console.log('Banner closed')}
/>
```

### Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `message` | `string` | *required* | The message to display |
| `severity` | `'error' \| 'warning' \| 'info' \| 'success'` | `'info'` | Banner style/color |
| `storageKey` | `string` | `null` | Key to persist dismissal in AsyncStorage |
| `autoHideDuration` | `number` | `null` | Auto-hide after X milliseconds |
| `onClose` | `function` | `null` | Callback when banner is closed |

### Integration Example (Mobile App)

Add to your App.js:

```jsx
// App.js
import MessageBanner from './src/components/MessageBanner';

function AppContent() {
  const { user, isLoading } = useAuth();
  
  return (
    <View style={{ flex: 1 }}>
      {/* Add banner at the top */}
      {user && (
        <MessageBanner
          message="New feature: You can now view tournament brackets!"
          severity="info"
          storageKey="tournament-brackets-announcement"
        />
      )}
      
      <NavigationContainer>
        {/* Your navigation */}
      </NavigationContainer>
    </View>
  );
}
```

---

## Common Use Cases

### 1. Announcement Banner

```tsx
// Web
<MessageBanner
  message="🎉 SAPS Golf App v2.0 is here! Check out the new dashboard."
  severity="success"
  storageKey="v2-announcement"
/>

// Mobile
<MessageBanner
  message="🎉 SAPS Golf App v2.0 is here! Check out the new dashboard."
  severity="success"
  storageKey="v2-announcement"
/>
```

### 2. Temporary Success Message

```tsx
// Web
<MessageBanner
  message="Score submitted successfully!"
  severity="success"
  autoHideDuration={3000}
/>

// Mobile
<MessageBanner
  message="Score submitted successfully!"
  severity="success"
  autoHideDuration={3000}
/>
```

### 3. Important Warning

```tsx
// Web
<MessageBanner
  message="⚠️ Maintenance scheduled for Sunday 2AM-4AM EST"
  severity="warning"
  storageKey="maintenance-jan-2025"
/>

// Mobile
<MessageBanner
  message="⚠️ Maintenance scheduled for Sunday 2AM-4AM EST"
  severity="warning"
  storageKey="maintenance-jan-2025"
/>
```

### 4. Error Alert

```tsx
// Web
<MessageBanner
  message="Unable to load leaderboard. Please try again later."
  severity="error"
/>

// Mobile
<MessageBanner
  message="Unable to load leaderboard. Please try again later."
  severity="error"
/>
```

---

## Clearing Dismissed Banners

If you need to show a previously dismissed banner again (e.g., for testing or new content):

### Web

```javascript
// Clear specific banner
localStorage.removeItem('banner-dismissed-season-signup-2025');

// Clear all banners
Object.keys(localStorage)
  .filter(key => key.startsWith('banner-dismissed-'))
  .forEach(key => localStorage.removeItem(key));
```

### Mobile

```javascript
import AsyncStorage from '@react-native-async-storage/async-storage';

// Clear specific banner
await AsyncStorage.removeItem('banner-dismissed-season-signup-2025');

// Clear all banners
const keys = await AsyncStorage.getAllKeys();
const bannerKeys = keys.filter(key => key.startsWith('banner-dismissed-'));
await AsyncStorage.multiRemove(bannerKeys);
```

---

## Styling

### Web

The web component uses Material-UI's `Alert` component and inherits your theme. You can customize by wrapping in a styled component or passing `sx` props.

### Mobile

The mobile component uses inline styles. Colors are automatically determined by severity level:

- **Info**: Blue tones
- **Success**: Green tones
- **Warning**: Orange tones
- **Error**: Red tones

To customize, modify the `getBackgroundColor()` and `getTextColor()` functions in `MessageBanner.js`.

---

## Best Practices

1. **Use unique storageKeys** - Include version or date in key (e.g., `"feature-announcement-jan-2025"`)
2. **Don't overuse** - Too many banners can annoy users
3. **Keep messages concise** - Short, actionable messages work best
4. **Choose appropriate severity** - Match the importance of your message
5. **Test dismissal** - Ensure banners don't reappear unexpectedly
6. **Consider timing** - Use autoHideDuration for temporary messages only

---

## Files

- **Web**: `packages/web/src/components/MessageBanner.tsx`
- **Mobile**: `packages/mobile/src/components/MessageBanner.js`
- **Documentation**: `packages/shared/docs/MESSAGE_BANNER_USAGE.md`

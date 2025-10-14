# Admin Mode Toggle System

## Overview

The admin mode toggle allows users with admin privileges to switch between regular user mode and admin mode for better testing and user experience. This prevents admins from always seeing admin-specific UI elements.

## How It Works

### 1. **Admin Role vs Admin Mode**
- **`isAdmin`**: Indicates if the user has admin privileges (role-based)
- **`adminModeEnabled`**: Indicates if admin mode is currently active (user preference)

### 2. **State Management**
- Admin mode preference is persisted in localStorage (web) or AsyncStorage (mobile)
- State is managed in the AuthContext for both platforms

### 3. **UI Components**

#### Web (`AdminModeToggle.tsx`)
```tsx
import { AdminModeToggle } from './components/common/AdminModeToggle';

// Usage in components
<AdminModeToggle size="sm" className="mr-4" />
```

#### Mobile (`AdminModeToggle.js`)
```jsx
import { AdminModeToggle } from './components/common/AdminModeToggle';

// Usage in components
<AdminModeToggle size="md" style={{ margin: 10 }} />
```

## Implementation Pattern

### Before (Old Pattern)
```tsx
const { isAdmin } = useAuth();

// Always show admin features if user is admin
{isAdmin && <AdminFeature />}
```

### After (New Pattern)
```tsx
const { isAdmin, adminModeEnabled } = useAuth();

// Only show admin features when both conditions are met
{isAdmin && adminModeEnabled && <AdminFeature />}
```

## Usage Examples

### 1. **Conditional Admin Menu Items**
```tsx
// Web
{hasAdminRole && adminModeEnabled && (
  <ListItem component={Link} to="/admin">
    <ListItemText primary="Admin" />
  </ListItem>
)}

// Mobile
{isAdmin && adminModeEnabled && (
  <TouchableOpacity onPress={() => navigate('Admin')}>
    <Text>Admin Panel</Text>
  </TouchableOpacity>
)}
```

### 2. **Admin-Only Buttons**
```tsx
const { isAdmin, adminModeEnabled } = useAuth();
const showAdminControls = isAdmin && adminModeEnabled;

return (
  <div>
    <RegularContent />
    {showAdminControls && (
      <Button onClick={handleAdminAction}>
        Admin Action
      </Button>
    )}
  </div>
);
```

### 3. **Component Props**
```tsx
<PlayerTeePreferences 
  playerId={playerId}
  isAdminView={isAdmin && adminModeEnabled} // Pass combined condition
/>
```

## Toggle Component Props

### Web (`AdminModeToggle`)
- `size?: 'sm' | 'md' | 'lg'` - Button size
- `className?: string` - Additional CSS classes

### Mobile (`AdminModeToggle`)
- `size?: 'sm' | 'md' | 'lg'` - Button size  
- `style?: object` - Additional styles

## Visual Indicators

### Web
- **User Mode**: Gray button with "User" label
- **Admin Mode**: Red button with "Admin" label
- Includes admin icon and status dot

### Mobile
- **User Mode**: Gray background with gray text
- **Admin Mode**: Red background with white text
- Includes admin icon and status indicator

## Benefits

1. **Better Testing**: Admins can test the regular user experience
2. **Cleaner UI**: Reduces visual clutter when admin features aren't needed
3. **User Experience**: Admins can focus on regular tasks without admin distractions
4. **Consistent State**: Admin mode preference persists across sessions

## Migration Guide

To update existing components:

1. **Import the new auth fields**:
   ```tsx
   const { isAdmin, adminModeEnabled } = useAuth();
   ```

2. **Replace admin checks**:
   ```tsx
   // Old
   {isAdmin && <AdminFeature />}
   
   // New
   {isAdmin && adminModeEnabled && <AdminFeature />}
   ```

3. **Add the toggle component** to your layout:
   ```tsx
   <AdminModeToggle size="sm" />
   ```

## Notes

- The toggle only appears for users with admin privileges
- Admin mode state is preserved across app restarts
- Console logs show when admin mode is toggled for debugging
- Both web and mobile implementations are consistent in behavior

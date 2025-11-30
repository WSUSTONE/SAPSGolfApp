# SAPS Golf App - Responsive Design Guide

This guide establishes consistent patterns for building responsive UI across the app using MUI's breakpoint system.

## MUI Breakpoints

| Breakpoint | Min Width | Typical Devices |
|------------|-----------|-----------------|
| `xs` | 0px | Small phones |
| `sm` | 600px | Large phones, small tablets |
| `md` | 900px | Tablets, small laptops |
| `lg` | 1200px | Desktops |
| `xl` | 1536px | Large desktops |

## Core Patterns

### 1. Responsive Spacing

Use object syntax for padding/margin that adapts to screen size:

```tsx
// ❌ Don't: Fixed padding
<Box sx={{ p: 3 }}>

// ✅ Do: Responsive padding
<Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
```

**Standard spacing scale:**
- **Page containers**: `p: { xs: 1, sm: 2, md: 3 }`
- **Cards/Papers**: `p: { xs: 1.5, sm: 2 }`
- **Tight spacing**: `p: { xs: 0.5, sm: 1 }`

### 2. Responsive Grid Layouts

```tsx
// ❌ Don't: Fixed columns
<Grid container spacing={3}>
  <Grid item xs={4}>

// ✅ Do: Responsive columns
<Grid container spacing={{ xs: 1, sm: 2, md: 3 }}>
  <Grid item xs={12} sm={6} md={4} lg={3}>
```

**Common grid patterns:**
- **Cards**: `xs={12} sm={6} md={4}` (1 → 2 → 3 columns)
- **Form fields**: `xs={12} sm={6}` (stack → side-by-side)
- **Sidebar + Content**: `xs={12} md={3}` + `xs={12} md={9}`

### 3. Responsive Typography

```tsx
// ❌ Don't: Fixed variant
<Typography variant="h4">Title</Typography>

// ✅ Do: Responsive variant or size
<Typography 
  variant="h4" 
  sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}
>
  Title
</Typography>
```

**Or use responsive variants:**
```tsx
const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
<Typography variant={isMobile ? 'h6' : 'h4'}>Title</Typography>
```

### 4. Conditional Rendering

Use `useMediaQuery` for showing/hiding elements:

```tsx
import { useMediaQuery, useTheme } from '@mui/material';

const MyComponent = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const isTablet = useMediaQuery(theme.breakpoints.between('sm', 'md'));
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));

  return (
    <>
      {/* Show only on mobile */}
      {isMobile && <MobileNav />}
      
      {/* Show only on desktop */}
      {isDesktop && <DesktopSidebar />}
      
      {/* Different content per breakpoint */}
      {isMobile ? <CompactTable /> : <FullTable />}
    </>
  );
};
```

### 5. Responsive Display

Use `display` prop for simple show/hide:

```tsx
// Hide on mobile, show on tablet+
<Box sx={{ display: { xs: 'none', sm: 'block' } }}>
  Desktop content
</Box>

// Show on mobile, hide on tablet+
<Box sx={{ display: { xs: 'block', sm: 'none' } }}>
  Mobile content
</Box>
```

### 6. Responsive Flex Direction

Stack items vertically on mobile, horizontally on desktop:

```tsx
<Box sx={{ 
  display: 'flex', 
  flexDirection: { xs: 'column', sm: 'row' },
  gap: { xs: 1, sm: 2 },
  alignItems: { xs: 'stretch', sm: 'center' }
}}>
  <Button>Action 1</Button>
  <Button>Action 2</Button>
</Box>
```

### 7. Responsive Tables

Tables are challenging on mobile. Options:

**Option A: Horizontal scroll**
```tsx
<TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
  <Table sx={{ minWidth: 650 }}>
```

**Option B: Hide columns on mobile**
```tsx
<TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>
  Less important data
</TableCell>
```

**Option C: Card layout on mobile**
```tsx
const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

{isMobile ? (
  <Stack spacing={2}>
    {data.map(item => <ItemCard key={item.id} {...item} />)}
  </Stack>
) : (
  <Table>...</Table>
)}
```

### 8. Responsive Images

```tsx
<Box
  component="img"
  src="/image.jpg"
  sx={{
    width: '100%',
    maxWidth: { xs: '100%', sm: 400, md: 600 },
    height: 'auto'
  }}
/>
```

### 9. Responsive Dialogs

```tsx
<Dialog 
  fullScreen={useMediaQuery(theme.breakpoints.down('sm'))}
  maxWidth="md"
  fullWidth
>
```

### 10. Scrollable Tabs

Always use scrollable tabs when there might be overflow:

```tsx
<Tabs
  variant="scrollable"
  scrollButtons="auto"
  allowScrollButtonsMobile
>
  <Tab label="Tab 1" />
  <Tab label="Tab 2" />
</Tabs>
```

## Component-Specific Patterns

### Navigation Drawer

Already implemented - collapses to hamburger menu on mobile.

### Forms

```tsx
<Grid container spacing={{ xs: 1, sm: 2 }}>
  <Grid item xs={12} sm={6}>
    <TextField fullWidth label="First Name" />
  </Grid>
  <Grid item xs={12} sm={6}>
    <TextField fullWidth label="Last Name" />
  </Grid>
  <Grid item xs={12}>
    <TextField fullWidth label="Email" />
  </Grid>
</Grid>
```

### Action Buttons

```tsx
<Box sx={{ 
  display: 'flex', 
  flexDirection: { xs: 'column', sm: 'row' },
  gap: 1,
  justifyContent: { sm: 'flex-end' }
}}>
  <Button variant="outlined" fullWidth sx={{ width: { sm: 'auto' } }}>
    Cancel
  </Button>
  <Button variant="contained" fullWidth sx={{ width: { sm: 'auto' } }}>
    Save
  </Button>
</Box>
```

### Stat Cards

```tsx
<Grid container spacing={{ xs: 1, sm: 2 }}>
  <Grid item xs={6} sm={4} md={3}>
    <Card>
      <CardContent sx={{ p: { xs: 1, sm: 2 }, textAlign: 'center' }}>
        <Typography variant="h4" sx={{ fontSize: { xs: '1.5rem', sm: '2rem' } }}>
          42
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Matches
        </Typography>
      </CardContent>
    </Card>
  </Grid>
</Grid>
```

## Testing Responsive Design

1. **Chrome DevTools**: Press F12 → Toggle device toolbar (Ctrl+Shift+M)
2. **Test these widths**: 375px (iPhone), 768px (iPad), 1024px (laptop), 1440px (desktop)
3. **Test orientation**: Portrait and landscape on tablets

## Quick Reference: Common Responsive Props

```tsx
// Padding/Margin
sx={{ p: { xs: 1, sm: 2, md: 3 } }}
sx={{ m: { xs: 1, md: 2 } }}
sx={{ px: { xs: 1, sm: 2 }, py: { xs: 2, sm: 3 } }}

// Width/Height
sx={{ width: { xs: '100%', sm: 'auto' } }}
sx={{ minHeight: { xs: 200, md: 300 } }}

// Display
sx={{ display: { xs: 'none', md: 'block' } }}
sx={{ display: { xs: 'block', md: 'none' } }}

// Flex
sx={{ flexDirection: { xs: 'column', sm: 'row' } }}
sx={{ justifyContent: { xs: 'center', sm: 'flex-start' } }}

// Typography
sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}
sx={{ textAlign: { xs: 'center', sm: 'left' } }}

// Grid
<Grid item xs={12} sm={6} md={4} lg={3}>
```

## Migration Checklist

When updating a component for responsiveness:

- [ ] Page container uses responsive padding
- [ ] Grid layouts use responsive columns
- [ ] Tables have horizontal scroll or mobile alternative
- [ ] Buttons stack vertically on mobile
- [ ] Typography scales appropriately
- [ ] Dialogs go fullScreen on mobile
- [ ] Tabs are scrollable
- [ ] Test at 375px, 768px, and 1440px widths

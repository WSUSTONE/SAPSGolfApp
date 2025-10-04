# Mobile Draft Implementation

## Overview
Mobile-optimized draft experience for SAPS Golf captains to participate in team drafts on-the-go.

## Screens Implemented

### 1. **DraftStatusScreen** (`src/screens/DraftStatusScreen.js`)
**Purpose**: Main entry point and status dashboard

**Features**:
- ⏰ **Turn indicator** - Large visual "YOUR TURN!" or countdown
- 📊 **Your roster** - Shows all 6 picks with completion status
- 🔄 **Auto-refresh** - Updates every 5 seconds
- 🎯 **Quick actions** - "Make Your Pick" and "View Full Board" buttons
- 👀 **Current pick display** - Shows which team is currently picking

**Layout**:
```
┌─────────────────────┐
│ Draft - Round 3/6   │ ← Header
├─────────────────────┤
│ ⏰ YOUR TURN NOW!   │ ← Turn Status
│        3 picks      │
│   Round 3 of 6      │
├─────────────────────┤
│ Current Pick:       │
│ Team Alpha          │
├─────────────────────┤
│ Your Roster:        │
│ ✓ R1: Player A      │
│ ✓ R2: Player B      │
│ ✓ R3: Player C      │
│ 4 R4: TBD          │
│ 5 R5: TBD          │
│ 6 R6: TBD          │
├─────────────────────┤
│ [🎯 Make Your Pick] │
│ [👁️ View Board]     │
└─────────────────────┘
```

### 2. **DraftPickerScreen** (`src/screens/DraftPickerScreen.js`)
**Purpose**: Player selection interface for making picks

**Features**:
- 🔍 **Search bar** - Real-time player name search
- 🏷️ **Position tabs** - Filter by position (1-6) or "All"
- ✅ **Visual selection** - Clear indication of selected player
- 📋 **Grouped list** - Players organized by position
- 🎯 **Fixed confirm button** - Always visible at bottom with player details
- ⚠️ **Confirmation dialog** - Double-check before committing

**Flow**:
1. User sees search bar at top
2. Tabs show available positions
3. Scrollable list of players (grouped by position)
4. Tap player to select
5. Selected player card appears at bottom with confirm button
6. Tap "Confirm Pick" → confirmation dialog → pick made

### 3. **DraftBoardScreen** (`src/screens/DraftBoardScreen.js`)
**Purpose**: Full draft board spectator view

**Features**:
- 📱 **Horizontal scroll** - Swipe between team columns
- 🎨 **Team highlighting**:
  - **Green**: Your team
  - **Blue**: Currently picking team
  - **Gray**: Other teams
- 🔄 **Pull to refresh** - Manual refresh capability
- 📊 **Full roster view** - All 6 rounds for each team
- 💡 **Swipe hint** - Shows "← Swipe to view all teams →"

**Layout**:
- Each team is a card ~75% of screen width
- Cards snap into place as you swipe
- Team header shows name + status
- 6 rounds displayed vertically in each card

## Integration Steps

### 1. Add to Navigation
```javascript
// In your navigation setup (e.g., App.js or navigation config)
import DraftStatusScreen from './screens/DraftStatusScreen';
import DraftPickerScreen from './screens/DraftPickerScreen';
import DraftBoardScreen from './screens/DraftBoardScreen';

// Add routes:
<Stack.Screen name="DraftStatus" component={DraftStatusScreen} />
<Stack.Screen name="DraftPicker" component={DraftPickerScreen} />
<Stack.Screen name="DraftBoard" component={DraftBoardScreen} />
```

### 2. Add DraftService to ServiceFactory
The screens use `serviceFactory.getDraftService()` - ensure DraftService is available:

```javascript
// In packages/mobile/src/config/supabase.js
import { DraftService } from '@saps-golf/shared';

// Add to ServiceFactory
getDraftService() {
  if (!this.draftService) {
    this.draftService = new DraftService(this.supabase);
  }
  return this.draftService;
}
```

### 3. Navigate from Dashboard
```javascript
// Example: Add draft card to DashboardScreen
<EnhancedCard>
  <Text style={CommonStyles.subtitle}>🎯 Season Draft</Text>
  <Text style={CommonStyles.bodyText}>
    Your team draft is in progress
  </Text>
  <EnhancedButton
    title="Go to Draft"
    onPress={() => navigation.navigate('DraftStatus', { draftId: 'draft-id-here' })}
  />
</EnhancedCard>
```

## API Requirements

All screens use the shared `DraftService` from `@saps-golf/shared`:

**Methods Used**:
- `getDraftState(draftId)` - Get current draft status and data
- `makeDraftPick(draftId, teamId, playerId, pickedBy)` - Make a pick

## Mobile-Specific Optimizations

1. **Compact Layout**: Uses vertical space efficiently with cards
2. **Touch-Friendly**: Large tap targets for player selection
3. **Search First**: Mobile users need search more than desktop
4. **Horizontal Scroll**: Teams displayed in swipeable horizontal layout
5. **Fixed Confirm Button**: Always visible during player selection
6. **Pull to Refresh**: Native mobile gesture for refreshing data
7. **Auto-Refresh**: Background polling every 5 seconds
8. **Visual Feedback**: Clear indication of turn status and selection

## User Experience Flow

### Captain's Turn:
1. Open app → Dashboard shows draft notification
2. Tap "Go to Draft"
3. See "YOUR TURN NOW!" status
4. Tap "Make Your Pick"
5. Search/browse players
6. Tap player → confirm → pick made
7. Return to status screen

### Waiting for Turn:
1. Open draft status screen
2. See "3 picks away" countdown
3. View roster progress
4. Tap "View Full Board" to spectate
5. Swipe through teams
6. Return when turn approaches

### Spectator:
1. Open draft status
2. See "You're spectating this draft"
3. Tap "View Full Board"
4. Watch draft progress in real-time

## Testing Checklist

- [ ] Navigation between all three screens works
- [ ] Turn countdown displays correctly
- [ ] Search filters players properly
- [ ] Position tabs filter correctly
- [ ] Pick confirmation works
- [ ] Draft board scrolls smoothly
- [ ] Your team highlighted in green
- [ ] Current team highlighted in blue
- [ ] Auto-refresh updates data
- [ ] Pull-to-refresh works
- [ ] Confirmation dialog prevents accidental picks
- [ ] Success message shown after pick
- [ ] Returns to status screen after pick

## Future Enhancements

1. **Push Notifications**: Alert when it's your turn
2. **Player Stats**: Show more player details in picker
3. **Draft History**: View past picks
4. **Team Comparison**: Compare rosters side-by-side
5. **Offline Mode**: Cache draft state for offline viewing
6. **Draft Chat**: Team communication during draft
7. **Pick Timer**: Show countdown for each pick
8. **Auto-Draft**: AI-assisted picks

## Notes

- All screens use consistent styling from `CommonStyles`
- Uses existing UI components (`EnhancedCard`, `EnhancedButton`, etc.)
- Follows player-auth mapping pattern (uses `player.id`)
- Mobile-optimized for small screens
- Designed for portrait orientation
- Uses "Position" terminology (not "Bucket")

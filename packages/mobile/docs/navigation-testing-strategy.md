# Navigation Testing Strategy - SAPS Golf Mobile App

## Overview
This document outlines the testing strategy for navigation flows in the SAPS Golf mobile app to prevent future navigation regressions and ensure correct parameter passing between screens.

## Critical Navigation Flows

### 1. Team Navigation Flow
**Path:** Dashboard → TeamScreen → TeamResultsScreen → ScoringScreen

**Test Cases:**
- [ ] Dashboard Team button passes correct `teamId` and `teamName`
- [ ] TeamScreen receives and displays correct team data
- [ ] TeamScreen "View Match Details" passes correct team parameters
- [ ] TeamResultsScreen loads correct team's matches
- [ ] Match detail tiles navigate to correct player's scorecard

### 2. Team Browser Flow
**Path:** TeamScreen → TeamsBrowserScreen → TeamScreen → TeamResultsScreen

**Test Cases:**
- [ ] TeamsBrowserScreen loads all teams in season
- [ ] Clicking different team passes correct `teamId` and `teamName`
- [ ] TeamScreen loads selected team (not logged-in player's team)
- [ ] Navigation maintains selected team context through entire flow

### 3. Match Detail Navigation
**Path:** TeamResultsScreen → ScoringScreen

**Test Cases:**
- [ ] Home player tile navigates to home player's scorecard
- [ ] Away player tile navigates to away player's scorecard
- [ ] Match object contains correct `player_match_id`, `tee_id`, `course_id`
- [ ] ScoringScreen loads correct player's scores and match data

## Testing Protocol

### Manual Testing Checklist

#### Before Each Navigation Test:
1. **Clear app state** - Force close and restart app
2. **Log navigation parameters** - Check debug logs for each step
3. **Verify data consistency** - Ensure IDs match between screens
4. **Test edge cases** - Empty states, missing data, network issues

#### Navigation Parameter Validation:
```javascript
// Add this debug logging to each navigation step:
console.log('🔍 Navigation Debug:', {
  from: 'ScreenName',
  to: 'TargetScreen',
  params: route.params,
  expectedParams: ['teamId', 'teamName', 'player_match_id'],
  timestamp: new Date().toISOString()
});
```

### Automated Testing (Future)

#### Unit Tests for Navigation Logic:
- Test parameter extraction from route.params
- Test fallback logic behavior
- Test match object construction
- Test team ID resolution

#### Integration Tests:
- Test complete navigation flows
- Test parameter passing between screens
- Test state persistence across navigation

## Common Navigation Issues & Solutions

### Issue 1: Fallback Logic Override
**Problem:** `route?.params?.teamId || playerData?.teamInfo?.team_id` causes fallback to logged-in player's team

**Solution:** Make navigation parameters explicit and required
```javascript
// Instead of fallback logic:
const teamId = route?.params?.teamId || playerData?.teamInfo?.team_id;

// Use explicit validation:
const teamId = route?.params?.teamId;
if (!teamId) {
  console.error('Missing required teamId parameter');
  return;
}
```

### Issue 2: Player Selection Ambiguity
**Problem:** `pair.homePlayer || pair.awayPlayer` always picks first available player

**Solution:** Separate clickable areas for each player
```javascript
// Home player click handler
onPress={() => navigateToPlayer(pair.homePlayer)}

// Away player click handler  
onPress={() => navigateToPlayer(pair.awayPlayer)}
```

### Issue 3: Stale Navigation State
**Problem:** Navigation parameters get cached or mixed up between screens

**Solution:** Always pass fresh parameters and validate them
```javascript
// Always construct fresh navigation parameters
const navigationParams = {
  teamId: currentTeam.id,
  teamName: currentTeam.name,
  timestamp: Date.now() // Force fresh state
};
```

## Debug Tools

### Navigation Logger
Add comprehensive logging to track navigation flow:

```javascript
const logNavigation = (from, to, params) => {
  console.log(`🔍 NAV: ${from} → ${to}`, {
    params,
    timestamp: new Date().toISOString(),
    stackDepth: navigation.getState().routes.length
  });
};
```

### Parameter Validator
Validate required parameters at each screen:

```javascript
const validateNavigationParams = (requiredParams, actualParams) => {
  const missing = requiredParams.filter(param => !actualParams[param]);
  if (missing.length > 0) {
    console.error('Missing navigation parameters:', missing);
    Alert.alert('Navigation Error', `Missing: ${missing.join(', ')}`);
  }
};
```

## Testing Schedule

### Before Each Release:
- [ ] Run complete navigation test suite
- [ ] Test on multiple devices/orientations
- [ ] Verify debug logs show correct parameter flow
- [ ] Test with different user accounts/teams

### After Navigation Changes:
- [ ] Test affected navigation flows
- [ ] Verify parameter passing still works
- [ ] Check for regression in other flows
- [ ] Update test cases if needed

## Success Criteria

Navigation is considered working correctly when:
1. **Explicit navigation** - Each screen navigates to exactly what user clicked
2. **Correct parameters** - All required IDs and data are passed correctly
3. **No fallback confusion** - Fallback logic doesn't override explicit selections
4. **Consistent state** - Navigation state remains consistent across app lifecycle
5. **Debug visibility** - All navigation steps are logged and traceable

## Maintenance

This testing strategy should be:
- Updated when new navigation flows are added
- Reviewed when navigation issues are reported
- Enhanced with automated tests as the app matures
- Used as a checklist for all navigation-related changes

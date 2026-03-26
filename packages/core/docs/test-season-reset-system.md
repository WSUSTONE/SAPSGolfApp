# Test Season Reset System

## Overview

A comprehensive admin tool for safely resetting test seasons in the SAPS Golf App. This system allows administrators to completely wipe all data associated with test seasons for development and testing purposes.

## Safety Features

### 🔒 **Season Name Validation**
- Only seasons containing "test" or "TEST" in the name can be reset
- Prevents accidental deletion of production data
- Validation occurs at both service and database levels

### 🔍 **Preview Before Reset**
- Shows exactly what data will be deleted before execution
- Displays record counts by table
- Allows administrators to review impact before proceeding

### ⚡ **Atomic Operations**
- Uses database RPC functions for atomic, transactional resets
- Either all data is deleted successfully or nothing is changed
- Proper error handling and rollback on failures

## Database Tables Reset (In Order)


### 1. **Draft System**
- `draft_picks` - Individual draft selections
- `drafts` - Draft session metadata

### 2. **Scoring Data**: `scores`, `player_matches` - Player-specific match data

### 3. **Tournament Data**
- `tournament_scores` - Tournament Standings
- `tournament_rounds` - Tournament round information
- `tournament_players` - Tournament participants
- `tournaments` - Tournament definitions

### 4. **Match Data**
- `matches` - Match information and scheduling

### 5. **Statistics & Recap Data**
- `player_season_recap` - Season-end player snapshots
- `team_season_recap` - Season-end team snapshots
- `player_season_statistics` - Season-specific player stats

### 6. **Team Structure**
- `team_players` - Player assignments to teams
- `teams` - Team definitions

## Architecture

### **Service Layer**
- `SeasonResetService` - TypeScript service with validation and error handling
- Methods: `resetTestSeason()`, `previewSeasonReset()`, `getTestSeasons()`
- Comprehensive logging and result reporting

### **Database Layer**
- `reset_test_season(p_season_id)` - RPC function for atomic reset
- `preview_test_season_reset(p_season_id)` - RPC function for preview
- SECURITY DEFINER functions with proper permissions

### **Web Interface**
- `SeasonResetTool` - React component for admin interface
- Preview dialog with detailed impact analysis
- Confirmation dialogs with safety warnings
- Real-time progress and result reporting

## Deployment Checklist

### **1. Database Setup**
- [ ] Deploy RPC functions: `reset_test_season_function.sql`
- [ ] Verify function permissions are granted
- [ ] Test functions with sample data

### **2. Service Integration**
- [ ] Add `SeasonResetService` to shared services
- [ ] Update service factory to include reset service
- [ ] Test service methods in development

### **3. Web Interface**
- [ ] Add `SeasonResetTool` component to admin section
- [ ] Update admin routing to include reset tool
- [ ] Test complete workflow in development

### **4. Testing**
- [ ] Create test season with sample data
- [ ] Verify preview functionality shows correct counts
- [ ] Execute reset and verify all data is removed
- [ ] Test error handling with invalid seasons

## Usage Instructions

### **For Administrators:**

1. **Access the Tool**
   - Navigate to Admin → Season Reset Tool
   - Only test seasons (containing "test") will be listed

2. **Preview Reset**
   - Click "Preview" for any test season
   - Review the impact analysis showing record counts
   - Verify the data to be deleted is correct

3. **Execute Reset**
   - Click "Reset" after reviewing preview
   - Confirm the action in the safety dialog
   - Monitor progress and review results

4. **Verify Results**
   - Check that all related data has been removed
   - Confirm season still exists but is now empty
   - Review detailed deletion summary

### **For Developers:**

```typescript
// Using the service directly
import { SeasonResetService } from '@saps-golf/shared/services/testdatahelpers/seasonResetService';

const resetService = new SeasonResetService(supabaseClient);

// Preview what would be deleted
const preview = await resetService.previewSeasonReset(seasonId);
console.log(`Would delete ${preview.data?.totalRecords} records`);

// Execute the reset
const result = await resetService.resetTestSeason(seasonId);
if (result.success) {
  console.log(`Reset completed in ${result.data?.resetDurationMs}ms`);
}
```

## Schema Improvements Implemented

### **1. Dependency-Aware Deletion Order**
- Tables are reset in proper order to avoid foreign key violations
- Handles complex relationships between drafts, teams, matches, and tournaments

### **2. Comprehensive Coverage**
- Includes all season-related data including statistics and recap tables
- Ensures complete cleanup with no orphaned records

### **3. Performance Optimized**
- Uses single RPC calls for atomic operations
- Minimizes round trips between application and database
- Provides detailed timing information

## Error Handling

### **Validation Errors**
- Season not found
- Season name doesn't contain "test"
- Insufficient permissions

### **Execution Errors**
- Database constraint violations
- Partial deletion failures
- Transaction rollback scenarios

### **Recovery**
- All operations are atomic - partial failures are rolled back
- Detailed error reporting for debugging
- Safe to retry after fixing underlying issues

## Security Considerations

### **Access Control**
- Only authenticated users can access reset functions
- Service role permissions for database operations
- Admin interface requires appropriate role permissions

### **Audit Trail**
- All reset operations are logged with timestamps
- Detailed record counts and duration tracking
- Error logging for failed operations

### **Data Protection**
- Multiple validation layers prevent production data deletion
- Confirmation dialogs with clear warnings
- Preview functionality to verify impact before execution

## Future Enhancements

### **Potential Improvements**
1. **Backup Integration** - Create backups before reset
2. **Selective Reset** - Reset only specific data types
3. **Scheduling** - Schedule resets for off-peak hours
4. **Notifications** - Email notifications for reset completion
5. **Metrics** - Track reset frequency and performance

### **Schema Enhancements**
1. **CASCADE Constraints** - Add more CASCADE foreign keys for easier cleanup
2. **Soft Deletes** - Option for soft deletion with recovery capability
3. **Reset Tracking** - Table to track reset history and frequency

This system provides a safe, comprehensive, and user-friendly way to reset test seasons while protecting production data and providing full visibility into the reset process.

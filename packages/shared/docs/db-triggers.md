# Database Triggers

This document contains all database triggers in the SAPS Golf App database.

## Player Statistics Triggers

### `trigger_update_player_statistics`

**Table:** player_matches  
**Events:** AFTER INSERT OR UPDATE  
**For Each:** ROW  
**Function:** update_player_statistics_from_match()

**Description:**
Automatically updates player statistics when player matches are completed with scores.

**Trigger Logic:**
1. Fires when player_matches table is modified (INSERT or UPDATE)
2. Only processes records where gross_score and net_score are not null
3. Calculates aggregated statistics from all completed matches for the player
4. Updates or inserts record in player_statistics_base table
5. Recalculates position rankings for all players

**SQL Definition:**
```sql
CREATE TRIGGER trigger_update_player_statistics
    AFTER INSERT OR UPDATE ON player_matches
    FOR EACH ROW
    EXECUTE FUNCTION update_player_statistics_from_match();
```

**Impact:**
- Ensures leaderboard data is always current when matches are completed
- Eliminates need for manual statistics updates
- Maintains data consistency across player_matches and player_statistics_base tables

## Future Triggers

Additional triggers may be added for:
- Team score updates when player matches are completed
- Match status changes when all player matches in a team match are completed
- Tournament standings updates
- Audit logging for admin actions

## Trigger Management

### Disabling Triggers (for bulk operations)
```sql
-- Disable trigger temporarily for bulk operations
ALTER TABLE player_matches DISABLE TRIGGER trigger_update_player_statistics;

-- Re-enable trigger after bulk operation
ALTER TABLE player_matches ENABLE TRIGGER trigger_update_player_statistics;

-- Use admin_backfill_player_statistics() to rebuild statistics after bulk operations
```

### Monitoring Trigger Performance
- Triggers are designed to be efficient and only process necessary data
- Statistics calculations are optimized with proper indexing
- Position recalculation uses efficient ranking queries

## Best Practices

1. **Bulk Operations**: Disable triggers during large data imports and use backfill functions afterward
2. **Testing**: Always test trigger behavior in development before production changes
3. **Monitoring**: Monitor trigger execution time during high-volume periods
4. **Rollback**: Keep backfill functions available to rebuild data if trigger issues occur

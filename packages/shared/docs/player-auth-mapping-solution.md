# Player-Auth Mapping Solution

## Problem
- Historical data creates players with auto-generated UUIDs
- Auth system creates users with different UUIDs
- Need to link existing players to new auth accounts

## Solution: Create `player_auth_mappings` table

### New Table Schema

```sql
CREATE TABLE player_auth_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  linked_at timestamp with time zone DEFAULT now(),
  linked_by uuid REFERENCES auth.users(id), -- Admin who linked them
  is_verified boolean DEFAULT false,
  notes text,
  
  -- Ensure one-to-one mapping
  UNIQUE(player_id),
  UNIQUE(auth_user_id)
);
```

### Migration Strategy

#### Option 1: Email-Based Linking (Recommended)
```sql
-- Add email column to players table if not exists
ALTER TABLE players ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE players ADD COLUMN IF NOT EXISTS phone text;

-- Create function to auto-link by email
CREATE OR REPLACE FUNCTION auto_link_player_by_email()
RETURNS trigger AS $$
BEGIN
  -- Try to find existing player by email
  INSERT INTO player_auth_mappings (player_id, auth_user_id, email, is_verified)
  SELECT p.id, NEW.id, NEW.email, true
  FROM players p
  WHERE p.email = NEW.email
  AND NOT EXISTS (
    SELECT 1 FROM player_auth_mappings WHERE player_id = p.id
  )
  LIMIT 1;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-link when user signs up
CREATE TRIGGER auto_link_player_trigger
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION auto_link_player_by_email();
```

#### Option 2: Admin-Managed Linking
```sql
-- Function for admins to manually link players
CREATE OR REPLACE FUNCTION link_player_to_auth(
  p_player_id uuid,
  p_auth_user_id uuid,
  p_linked_by uuid DEFAULT NULL
)
RETURNS boolean AS $$
BEGIN
  INSERT INTO player_auth_mappings (player_id, auth_user_id, linked_by, is_verified)
  VALUES (p_player_id, p_auth_user_id, p_linked_by, true)
  ON CONFLICT (player_id) DO UPDATE SET
    auth_user_id = EXCLUDED.auth_user_id,
    linked_by = EXCLUDED.linked_by,
    linked_at = now();
  
  RETURN true;
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$ LANGUAGE plpgsql;
```

### Application Layer Changes

#### 1. Helper Functions
```typescript
// Get player_id from auth_user_id
export async function getPlayerIdFromAuth(authUserId: string): Promise<string | null> {
  const { data } = await supabase
    .from('player_auth_mappings')
    .select('player_id')
    .eq('auth_user_id', authUserId)
    .single();
  
  return data?.player_id || null;
}

// Get auth_user_id from player_id
export async function getAuthIdFromPlayer(playerId: string): Promise<string | null> {
  const { data } = await supabase
    .from('player_auth_mappings')
    .select('auth_user_id')
    .eq('player_id', playerId)
    .single();
  
  return data?.auth_user_id || null;
}

// Check if player is linked to auth
export async function isPlayerLinked(playerId: string): Promise<boolean> {
  const { count } = await supabase
    .from('player_auth_mappings')
    .select('*', { count: 'exact', head: true })
    .eq('player_id', playerId);
  
  return count > 0;
}
```

#### 2. Auth Context Updates
```typescript
// Update your auth context to include player info
interface AuthContextType {
  user: User | null;
  playerId: string | null; // Add this
  playerData: Player | null; // Add this
  // ... other auth properties
}

// In your auth provider
useEffect(() => {
  if (user) {
    // Get linked player data
    getPlayerIdFromAuth(user.id).then(async (playerId) => {
      if (playerId) {
        const { data: playerData } = await supabase
          .from('players')
          .select('*')
          .eq('id', playerId)
          .single();
        
        setPlayerId(playerId);
        setPlayerData(playerData);
      }
    });
  }
}, [user]);
```

### Benefits

1. **🔄 Backward Compatibility**: All existing historical data remains intact
2. **🔗 Flexible Linking**: Multiple ways to link players to auth accounts
3. **👥 Admin Control**: Admins can manage player-auth relationships
4. **📧 Auto-Linking**: Email-based automatic linking for seamless UX
5. **🛡️ Data Integrity**: Prevents duplicate linkings with unique constraints
6. **📊 Audit Trail**: Track when and who linked accounts

### Implementation Steps

1. **Create the mapping table**
2. **Add email/phone to players table** (for auto-linking)
3. **Update import scripts** to populate player emails from CSV
4. **Create linking functions** (auto and manual)
5. **Update application auth logic** to use mappings
6. **Build admin interface** for managing unlinked players

### Admin Interface Features

- **Unlinked Players Dashboard**: Show players without auth accounts
- **Manual Linking Tool**: Search and link players to auth accounts
- **Bulk Import**: Link multiple players via CSV upload
- **Verification System**: Confirm player identity before linking

This approach gives you maximum flexibility while preserving all your historical data!

# Database Migrations

This directory contains SQL migration files for the SAPS Golf App database.

## How to Apply Migrations

### Option 1: Using Supabase CLI

1. Install the Supabase CLI if you haven't already:
   ```bash
   npm install -g supabase
   ```

2. Link your project:
   ```bash
   supabase link --project-ref YOUR_PROJECT_REF
   ```

3. Apply migrations:
   ```bash
   supabase db push
   ```

### Option 2: Using Supabase Dashboard

1. Navigate to the Supabase Dashboard
2. Select your project
3. Go to the SQL Editor
4. Copy the contents of the migration file
5. Paste into the SQL Editor
6. Execute the SQL

## Migration Files

- `20251003_create_season_rpc.sql` - Creates RPC functions for season operations to bypass RLS policies

## Troubleshooting

If you encounter RLS policy errors when creating or updating seasons, make sure the RPC functions have been properly created in the database. These functions use `SECURITY DEFINER` to bypass RLS policies.

For more information, see the [Supabase documentation on RLS](https://supabase.io/docs/guides/auth/row-level-security).

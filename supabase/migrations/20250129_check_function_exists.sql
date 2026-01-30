-- Check if the function exists and can be called
-- This will help us debug why no logs are appearing

-- Check if function exists
SELECT 
  proname as function_name,
  proargtypes as argument_types,
  proargnames as argument_names,
  prorettype as return_type,
  procost as execution_cost
FROM pg_proc 
WHERE proname = 'schedule_draft' 
AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public');

-- Test if we can call the function with a simple test
-- Replace with actual values from your database
/*
DO $$
DECLARE
  v_result JSON;
BEGIN
  -- Test call with hardcoded values
  SELECT public.schedule_draft(
    '00000000-0000-0000-0000-000000000000'::uuid, 
    12::integer, 
    NOW()::timestamptz
  ) INTO v_result;
  
  RAISE LOG 'Function test result: %', v_result;
  RAISE NOTICE 'Function test result: %', v_result;
END;
$$;
*/

-- Check all functions with "draft" in the name
SELECT 
  proname,
  proargtypes,
  proargnames
FROM pg_proc 
WHERE proname LIKE '%draft%'
AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public');

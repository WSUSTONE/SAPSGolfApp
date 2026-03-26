-- Function to get a table's definition
CREATE OR REPLACE FUNCTION get_table_definition(p_table_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
    v_result TEXT;
BEGIN
    SELECT pg_get_tabledef(p_table_name)
    INTO v_result;
    
    RETURN v_result;
EXCEPTION
    WHEN OTHERS THEN
        RETURN 'Error retrieving table definition: ' || SQLERRM;
END;
$$;

-- Function to get a view's definition
CREATE OR REPLACE FUNCTION get_view_definition(p_view_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
    v_result TEXT;
BEGIN
    SELECT pg_get_viewdef(p_view_name)
    INTO v_result;
    
    RETURN v_result;
EXCEPTION
    WHEN OTHERS THEN
        RETURN 'Error retrieving view definition: ' || SQLERRM;
END;
$$;

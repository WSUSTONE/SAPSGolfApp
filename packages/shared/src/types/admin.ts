import { PostgrestError } from "@supabase/supabase-js";


/**
 * Admin operation response interface
 */
export interface AdminOperationResult<T> {
    data: T | null;
    error: PostgrestError | Error | null;
    success: boolean;
  }
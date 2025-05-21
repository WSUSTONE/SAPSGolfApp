import { vi } from 'vitest'

// Mock Supabase client in the simplest way
vi.mock('@supabase/supabase-js', () => {
  return {
    createClient: () => ({
      from: () => ({
        select: () => ({
          eq: () => ({ data: [], error: null }),
          data: [], 
          error: null
        }),
        insert: () => ({ data: [], error: null }),
        update: () => ({ data: [], error: null })
      })
    })
  }
})

// Mock UUID to return predictable values
vi.mock('uuid', () => ({
  v4: () => 'test-uuid'
}))

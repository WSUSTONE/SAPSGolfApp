import { vi } from 'vitest'

const enableAllLogs = process?.env?.VITEST_LOGS === '1' || process?.env?.VITEST_LOGS === 'true'

if (!globalThis.__ORIGINAL_CONSOLE__) {
  globalThis.__ORIGINAL_CONSOLE__ = {
    log: console.log,
    info: console.info,
    warn: console.warn,
    error: console.error,
    debug: console.debug,
  }
}

const shouldLog = () => {
  if (enableAllLogs) return true
  return Boolean(globalThis.__VITEST_TEST_LOGS__)
}

console.log = (...args) => {
  if (shouldLog()) globalThis.__ORIGINAL_CONSOLE__.log(...args)
}

console.info = (...args) => {
  if (shouldLog()) globalThis.__ORIGINAL_CONSOLE__.info(...args)
}

console.warn = (...args) => {
  if (shouldLog()) globalThis.__ORIGINAL_CONSOLE__.warn(...args)
}

console.error = (...args) => {
  if (shouldLog()) globalThis.__ORIGINAL_CONSOLE__.error(...args)
}

console.debug = (...args) => {
  if (shouldLog()) globalThis.__ORIGINAL_CONSOLE__.debug(...args)
}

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

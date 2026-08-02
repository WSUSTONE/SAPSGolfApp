/**
 * Minimal chainable Supabase client mock for RNTL component tests.
 *
 * Supports the subset of the supabase-js query builder used by mobile
 * screens: `.from(table).select(...).eq(...).single()` and `.rpc(name, params)`,
 * plus no-op realtime channel methods.
 *
 * Usage:
 *   const supabase = createSupabaseMock({
 *     tables: { tournaments: { data: { scoring_type: 'best_ball_2' }, error: null } },
 *     rpc: { get_course_holes: () => ({ data: [...], error: null }) },
 *   });
 */
function createSupabaseMock({ tables = {}, rpc = {} } = {}) {
  const rpcCalls = [];

  const rpcMock = jest.fn((name, params) => {
    rpcCalls.push({ name, params });
    const handler = rpc[name];
    if (!handler) {
      return Promise.resolve({ data: null, error: new Error(`No mock configured for rpc "${name}"`) });
    }
    const result = typeof handler === 'function' ? handler(params) : handler;
    return Promise.resolve(result);
  });

  const from = jest.fn((table) => {
    const tableConfig = tables[table] ?? { data: null, error: null };
    const resolveConfig = () => (typeof tableConfig === 'function' ? tableConfig() : tableConfig);

    const builder = {
      select: jest.fn(() => builder),
      eq: jest.fn(() => builder),
      order: jest.fn(() => builder),
      limit: jest.fn(() => builder),
      single: jest.fn(() => Promise.resolve(resolveConfig())),
      maybeSingle: jest.fn(() => Promise.resolve(resolveConfig())),
      // Allow `await supabase.from(x).select(...)` without `.single()`.
      then: (resolve, reject) => Promise.resolve(resolveConfig()).then(resolve, reject),
    };
    return builder;
  });

  const channel = jest.fn(() => {
    const chan = {
      on: jest.fn(() => chan),
      subscribe: jest.fn(() => chan),
    };
    return chan;
  });

  return {
    rpc: rpcMock,
    from,
    channel,
    removeChannel: jest.fn(),
    _rpcCalls: rpcCalls,
  };
}

module.exports = { createSupabaseMock };

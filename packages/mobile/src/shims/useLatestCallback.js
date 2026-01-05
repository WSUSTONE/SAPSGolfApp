import { useCallback, useRef } from 'react';

/**
 * Minimal replacement for the CommonJS default export that older libraries expect.
 * Matches the behavior of use-latest-callback@0.1.x by returning a stable callback
 * reference whose implementation always points to the latest handler.
 */
export default function useLatestCallback(fn) {
  const ref = useRef(fn);
  ref.current = fn;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback((...args) => ref.current?.(...args), []);
}

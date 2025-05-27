import { useEffect, useRef, useCallback } from 'react';

/**
 * Custom hook to track if the component is mounted.
 * Helps prevent memory leaks and "Can't perform a React state update on an unmounted component" warnings.
 * @returns {() => boolean} A function that returns true if the component is mounted
 */
export function useIsMounted(): () => boolean {
  const isMounted = useRef<boolean>(false);

  useEffect(() => {
    isMounted.current = true;
    
    return () => {
      isMounted.current = false;
    };
  }, []);

  return useCallback(() => isMounted.current, []);
}

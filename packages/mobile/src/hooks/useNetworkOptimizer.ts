import { useCallback, useEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { CacheService } from '../services/cacheService';

interface QueuedRequest {
  id: string;
  execute: () => Promise<any>;
  retried: number;
  priority: number; // Higher number = higher priority
}

/**
 * Hook that provides network optimization capabilities
 * - Monitors connection quality and status
 * - Queues and batches requests when connection is poor
 * - Persists critical requests for retry when back online
 * - Implements debouncing for frequent data fetches
 */
export function useNetworkOptimizer() {
  const [isConnected, setIsConnected] = useState<boolean | null>(null);
  const [connectionQuality, setConnectionQuality] = useState<'poor' | 'good' | 'unknown'>('unknown');
  const [isSynchronizing, setIsSynchronizing] = useState(false);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  
  // Queue for requests that should be retried when back online
  const requestQueue = useRef<QueuedRequest[]>([]);
  const isProcessingQueue = useRef(false);
  
  // Debounce timer refs
  const debounceTimers = useRef<Record<string, NodeJS.Timeout>>({});
  
  // Set up network status monitoring
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsConnected(state.isConnected);
      
      // Determine connection quality based on type
      if (state.type === 'wifi' || state.type === 'ethernet') {
        setConnectionQuality('good');
      } else if (state.type === 'cellular') {
        // On cellular, we can further check connection quality
        if (state.details?.cellularGeneration === '4g' || state.details?.cellularGeneration === '5g') {
          setConnectionQuality('good');
        } else {
          setConnectionQuality('poor');
        }
      } else if (state.isConnected) {
        setConnectionQuality('unknown');
      } else {
        setConnectionQuality('poor');
      }
      
      // If we're back online, process the queue
      if (state.isConnected && requestQueue.current.length > 0) {
        processQueue();
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);
  
  // Process the request queue
  const processQueue = useCallback(async () => {
    if (isProcessingQueue.current || requestQueue.current.length === 0) return;
    
    const isConnected = (await NetInfo.fetch()).isConnected;
    if (!isConnected) return;
    
    isProcessingQueue.current = true;
    setIsSynchronizing(true);
    
    try {
      // Sort by priority (higher priority first)
      requestQueue.current.sort((a, b) => b.priority - a.priority);
      
      // Process up to 3 requests in parallel to avoid overwhelming the network
      while (requestQueue.current.length > 0) {
        const batch = requestQueue.current.splice(0, 3);
        setPendingRequestsCount(requestQueue.current.length);
        
        // Execute in parallel
        const results = await Promise.allSettled(batch.map(request => request.execute()));
        
        // Check for failures and requeue if needed
        results.forEach((result, index) => {
          if (result.status === 'rejected' && batch[index].retried < 2) {
            // Requeue with increased retry count and priority
            requestQueue.current.push({
              ...batch[index],
              retried: batch[index].retried + 1,
              priority: batch[index].priority + 1
            });
            setPendingRequestsCount(requestQueue.current.length);
          }
        });
        
        // Small delay between batches to prevent network congestion
        if (requestQueue.current.length > 0) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }
    } finally {
      isProcessingQueue.current = false;
      setIsSynchronizing(false);
      setPendingRequestsCount(0);
    }
  }, []);
  
  // Debounced execution of a callback
  const debounce = useCallback((key: string, callback: () => Promise<any>, delayMs: number = 300) => {
    if (debounceTimers.current[key]) {
      clearTimeout(debounceTimers.current[key]);
    }
    
    debounceTimers.current[key] = setTimeout(async () => {
      try {
        await callback();
      } catch (error) {
        console.error(`Error in debounced callback (${key}):`, error);
      } finally {
        delete debounceTimers.current[key];
      }
    }, delayMs);
    
    return () => {
      if (debounceTimers.current[key]) {
        clearTimeout(debounceTimers.current[key]);
        delete debounceTimers.current[key];
      }
    };
  }, []);
  
  // Queue a request for execution
  const queueRequest = useCallback((id: string, execute: () => Promise<any>, priority: number = 1) => {
    requestQueue.current.push({
      id,
      execute,
      retried: 0,
      priority
    });
    
    setPendingRequestsCount(requestQueue.current.length);
    
    // Try processing the queue immediately if online
    if (isConnected) {
      processQueue();
    }
    
    // Return a function to cancel the queued request
    return () => {
      const index = requestQueue.current.findIndex(r => r.id === id);
      if (index >= 0) {
        requestQueue.current.splice(index, 1);
        setPendingRequestsCount(requestQueue.current.length);
      }
    };
  }, [isConnected, processQueue]);
  
  // Force synchronization of any pending requests
  const synchronize = useCallback(async () => {
    if (isConnected) {
      await processQueue();
      return true;
    }
    return false;
  }, [isConnected, processQueue]);

  // Clear expired caches to free up storage
  const clearExpiredCache = useCallback(async () => {
    try {
      await CacheService.clearExpired();
      return true;
    } catch (error) {
      console.error('Error clearing expired cache:', error);
      return false;
    }
  }, []);
  
  return {
    isConnected,
    connectionQuality,
    isSynchronizing,
    pendingRequestsCount,
    queueRequest,
    debounce,
    synchronize,
    clearExpiredCache
  };
}

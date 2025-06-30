import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Default cache expiration time in milliseconds (5 minutes)
 */
const DEFAULT_CACHE_TIME = 5 * 60 * 1000;

/**
 * Configuration options for cache operations
 */
export interface CacheOptions {
  /** The unique key for the cached item */
  key: string;
  /** Time-to-live in milliseconds (optional, defaults to 5 minutes) */
  ttl?: number;
}

/**
 * Structure for storing items in the cache
 */
interface CacheItem<T> {
  /** The cached data */
  data: T;
  /** Timestamp when the data was cached */
  timestamp: number;
  /** Time-to-live in milliseconds */
  ttl: number;
}

/**
 * Service for caching data in mobile app
 * Provides methods to store, retrieve and manage cached data
 */
export class CacheService {
  /**
   * Stores prefix for cache keys to avoid collisions
   * @private
   */
  private static readonly PREFIX = 'saps_golf_cache_';

  /**
   * Get a cached item by key
   * @param key The cache key
   * @returns The cached data or null if not found or expired
   */
  static async get<T>(key: string): Promise<T | null> {
    try {
      const cachedData = await AsyncStorage.getItem(`${this.PREFIX}${key}`);
      if (!cachedData) return null;
      
      const { data, timestamp, ttl } = JSON.parse(cachedData) as CacheItem<T>;
      const isExpired = Date.now() - timestamp > (ttl || DEFAULT_CACHE_TIME);
      
      if (isExpired) {
        // Remove expired item
        await this.clear(key);
        return null;
      }
      
      return data;
    } catch (error) {
      console.error('Cache retrieval error:', error);
      return null;
    }
  }
  
  /**
   * Store data in the cache
   * @param key The cache key
   * @param data The data to cache
   * @param ttl Optional time-to-live in milliseconds
   */
  static async set<T>(key: string, data: T, ttl?: number): Promise<void> {
    try {
      const cacheItem: CacheItem<T> = {
        data,
        timestamp: Date.now(),
        ttl: ttl || DEFAULT_CACHE_TIME
      };
      
      await AsyncStorage.setItem(`${this.PREFIX}${key}`, JSON.stringify(cacheItem));
    } catch (error) {
      console.error('Cache storage error:', error);
    }
  }
  
  /**
   * Remove an item from the cache
   * @param key The cache key
   */
  static async clear(key: string): Promise<void> {
    try {
      await AsyncStorage.removeItem(`${this.PREFIX}${key}`);
    } catch (error) {
      console.error('Cache removal error:', error);
    }
  }
  
  /**
   * Clear all cache items
   */
  static async clearAll(): Promise<void> {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const cacheKeys = keys.filter(key => key.startsWith(this.PREFIX));
      await AsyncStorage.multiRemove(cacheKeys);
    } catch (error) {
      console.error('Cache clear all error:', error);
    }
  }
  
  /**
   * Get a cached item or fetch it if not available/expired
   * @param key The cache key
   * @param fetchFn Function to fetch the data if not cached
   * @param ttl Optional time-to-live in milliseconds
   * @returns The data from cache or fetch function
   */
  static async getOrFetch<T>(
    key: string, 
    fetchFn: () => Promise<T>, 
    ttl?: number
  ): Promise<T> {
    const cachedData = await this.get<T>(key);
    
    if (cachedData !== null) {
      return cachedData;
    }
    
    // Not in cache or expired, fetch fresh data
    const freshData = await fetchFn();
    
    // Store in cache for future use
    await this.set(key, freshData, ttl);
    
    return freshData;
  }

  /**
   * Clear all expired cache entries
   * @returns Promise that resolves when all expired items are removed
   */
  static async clearExpired(): Promise<void> {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const cacheKeys = keys.filter(key => key.startsWith(this.PREFIX));
      
      const expiredKeys: string[] = [];
      
      // Check each cache item for expiration
      for (const cacheKey of cacheKeys) {
        try {
          const cachedDataString = await AsyncStorage.getItem(cacheKey);
          if (!cachedDataString) continue;
          
          const { timestamp, ttl } = JSON.parse(cachedDataString) as CacheItem<unknown>;
          const isExpired = Date.now() - timestamp > (ttl || DEFAULT_CACHE_TIME);
          
          if (isExpired) {
            expiredKeys.push(cacheKey);
          }
        } catch (error) {
          console.error(`Error checking cache item ${cacheKey}:`, error);
        }
      }
      
      // Remove all expired items at once
      if (expiredKeys.length > 0) {
        await AsyncStorage.multiRemove(expiredKeys);
        console.log(`Cleared ${expiredKeys.length} expired cache items`);
      }
    } catch (error) {
      console.error('Failed to clear expired cache:', error);
      throw error;
    }
  }
}

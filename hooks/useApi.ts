import { useCallback, useEffect, useRef, useState } from "react";

export type ApiState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
};

type UseApiOptions<T> = {
  /** Called when data is successfully fetched */
  onSuccess?: (data: T) => void;
  /** Called when an error occurs */
  onError?: (error: string) => void;
  /** Set to false to skip the initial fetch (useful for conditional fetching) */
  enabled?: boolean;
  /** Unique key used to cache the response in memory */
  cacheKey?: string;
  /** How long (in ms) the cached data is considered fresh. Default: 5 minutes */
  cacheDuration?: number;
};

// ── In-memory cache ───────────────────────────────────────────────────────────

const cache = new Map<string, { data: unknown; timestamp: number }>();

// Dev-only cache stats (only populated in development)
export const cacheStats = {
  hits: 0,
  misses: 0,
  reset() {
    this.hits = 0;
    this.misses = 0;
  },
};

/**
 * Generic data-fetching hook with:
 * - In-memory caching with configurable TTL
 * - AbortController cleanup on unmount
 * - Loading / error / data states
 * - Manual refetch that bypasses cache
 *
 * @example
 * const { data, loading, error, refetch } = useApi(
 *   async (signal) => fetch("/api/admin/sections", { signal }).then(r => r.json()),
 *   { cacheKey: "admin-sections", cacheDuration: 5 * 60 * 1000 },
 * );
 */
export function useApi<T>(
  fetcher: (signal?: AbortSignal) => Promise<T>,
  options: UseApiOptions<T> = {},
): ApiState<T> {
  const {
    onSuccess,
    onError,
    enabled = true,
    cacheKey,
    cacheDuration = 5 * 60 * 1000, // 5 minutes default
  } = options;

  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(() => Boolean(enabled));
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);
  // Keep the latest fetcher in a ref so fetchData doesn't need to re-create
  // on every render when the consumer passes an inline function.
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const fetchData = useCallback(
    async (skipCache = false) => {
      // Check cache first (unless skipCache is true)
      if (cacheKey && !skipCache) {
        const cached = cache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < cacheDuration) {
          if (process.env.NODE_ENV === "development") cacheStats.hits++;
          setData(cached.data as T);
          setLoading(false);
          return;
        }
        if (process.env.NODE_ENV === "development") cacheStats.misses++;
      }

      // Cancel previous request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      abortControllerRef.current = new AbortController();
      setLoading(true);
      setError(null);

      try {
        const result = await fetcherRef.current(abortControllerRef.current.signal);

        if (isMountedRef.current) {
          setData(result);
          setError(null);

          // Cache the result
          if (cacheKey) {
            cache.set(cacheKey, { data: result, timestamp: Date.now() });
          }

          onSuccess?.(result);
        }
      } catch (err) {
        // Don't set error state if request was aborted
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }

        if (isMountedRef.current) {
          const errorMessage =
            err instanceof Error ? err.message : "An unexpected error occurred";
          setError(errorMessage);
          onError?.(errorMessage);
        }
      } finally {
        if (isMountedRef.current) {
          setLoading(false);
        }
      }
    },
    // fetcherRef is stable so it is intentionally omitted from deps;
    // onSuccess/onError are kept because callers may memoize them.
    [onSuccess, onError, cacheKey, cacheDuration],
  );

  useEffect(() => {
    isMountedRef.current = true;

    if (enabled) {
      void fetchData();
    } else {
      setLoading(false);
    }

    return () => {
      isMountedRef.current = false;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [enabled, fetchData]);

  return { data, loading, error, refetch: () => fetchData(true) };
}

/**
 * Clear one or all entries from the in-memory cache.
 *
 * Known cache keys:
 *   Admin:   "admin-sections" | "admin-students-{id|all}" | "admin-tasks-{active|expired|all}"
 *            "admin-requests" | "admin-audit-logs-{limit}"
 *   Student: "student-tasks" | "student-attendance" | "student-grade" | "student-profile"
 */
export function clearApiCache(key?: string) {
  if (key) {
    cache.delete(key);
  } else {
    cache.clear();
  }
}

/**
 * Returns the list of keys currently in the cache. Useful for debugging.
 * @example console.log(getCacheKeys()); // ["admin-sections", "student-tasks"]
 */
export function getCacheKeys(): string[] {
  return Array.from(cache.keys());
}

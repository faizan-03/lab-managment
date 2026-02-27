import { useCallback, useEffect, useRef, useState } from "react";

export type ApiState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
};

type UseApiOptions<T> = {
  onSuccess?: (data: T) => void;
  onError?: (error: string) => void;
  enabled?: boolean;
  cacheKey?: string;
  cacheDuration?: number; // in milliseconds
};

// Simple in-memory cache
const cache = new Map<string, { data: unknown; timestamp: number }>();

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

  const fetchData = useCallback(
    async (skipCache = false) => {
      // Check cache first (unless skipCache is true)
      if (cacheKey && !skipCache) {
        const cached = cache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < cacheDuration) {
          setData(cached.data as T);
          setLoading(false);
          return;
        }
      }

      // Cancel previous request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      abortControllerRef.current = new AbortController();
      setLoading(true);
      setError(null);

      try {
        const result = await fetcher(abortControllerRef.current.signal);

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
    [fetcher, onSuccess, onError, cacheKey, cacheDuration],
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

// Clear cache utility
export function clearApiCache(key?: string) {
  if (key) {
    cache.delete(key);
  } else {
    cache.clear();
  }
}

/**
 * Optimistic update helper
 * Updates UI immediately, then syncs with server
 */

// NOTE: A module-level counter was previously used here and leaked across SSR
// requests. Replaced with per-call random IDs that are safe in both SSR and
// browser contexts.

export type OptimisticUpdate<T> = {
  optimisticData: T;
  rollback: () => T;
  tempId: string;
};

export function createOptimisticUpdate<T>(
  currentData: T[],
  newItem: T,
  idKey: keyof T = "id" as keyof T,
): OptimisticUpdate<T[]> {
  const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const optimisticItem = { ...newItem, [idKey]: tempId };
  const optimisticData = [...currentData, optimisticItem as T];

  return {
    optimisticData,
    rollback: () => currentData,
    tempId,
  };
}

export function updateOptimisticItem<T>(
  currentData: T[],
  tempId: string | number,
  realItem: T,
  idKey: keyof T = "id" as keyof T,
): T[] {
  return currentData.map((item) => (item[idKey] === tempId ? realItem : item));
}

export function removeOptimisticItem<T>(
  currentData: T[],
  id: string | number,
  idKey: keyof T = "id" as keyof T,
): T[] {
  return currentData.filter((item) => item[idKey] !== id);
}

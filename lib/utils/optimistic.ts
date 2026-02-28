/**
 * Optimistic update helper
 * Updates UI immediately, then syncs with server
 */

let optimisticCounter = 0;

export type OptimisticUpdate<T> = {
  optimisticData: T;
  rollback: () => T;
};

export function createOptimisticUpdate<T>(
  currentData: T[],
  newItem: T,
  idKey: keyof T = "id" as keyof T,
): OptimisticUpdate<T[]> {
  const tempId = `temp-${Date.now()}-${++optimisticCounter}`;
  const optimisticItem = { ...newItem, [idKey]: tempId };
  const optimisticData = [...currentData, optimisticItem as T];

  return {
    optimisticData,
    rollback: () => currentData,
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

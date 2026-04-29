export type SuggestionCacheKey = string;

type CacheEntry<T> = {
  value: T;
  expiresAtMs: number;
};

const cache = new Map<SuggestionCacheKey, CacheEntry<unknown>>();

export function getCached<T>(key: SuggestionCacheKey): T | undefined {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAtMs) {
    cache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function setCached<T>(key: SuggestionCacheKey, value: T, ttlMs: number) {
  cache.set(key, { value, expiresAtMs: Date.now() + ttlMs });
}

export function makeCacheKey(parts: Record<string, unknown>): string {
  // Stable + compact-ish key for small payloads (MVP)
  return JSON.stringify(parts);
}


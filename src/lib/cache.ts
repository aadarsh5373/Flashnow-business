import Redis from "ioredis";

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const memoryCache = new Map<string, MemoryEntry>();
let redisClient: Redis | null = null;
let redisAttempted = false;

function getRedisClient(): Redis | null {
  if (process.env.DEMO_MODE === "true" || !process.env.REDIS_URL) {
    return null;
  }
  if (!redisAttempted) {
    redisAttempted = true;
    try {
      redisClient = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 1,
        lazyConnect: true,
      });
      redisClient.on("error", () => {
        // Silently degrade to in-memory cache when Redis is unreachable
      });
    } catch {
      redisClient = null;
    }
  }
  return redisClient;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (client) {
    try {
      const raw = await client.get(key);
      if (raw) return JSON.parse(raw) as T;
    } catch {
      // fall through to memory
    }
  }
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return JSON.parse(entry.value) as T;
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
  const serialized = JSON.stringify(value);
  const client = getRedisClient();
  if (client) {
    try {
      await client.set(key, serialized, "EX", ttlSeconds);
    } catch {
      // fall through to memory
    }
  }
  memoryCache.set(key, {
    value: serialized,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

export async function cacheDel(key: string): Promise<void> {
  const client = getRedisClient();
  if (client) {
    try {
      await client.del(key);
    } catch {
      // fall through to memory
    }
  }
  memoryCache.delete(key);
}

export const CACHE_KEYS = {
  GLOBAL_RULES: "fn:dispatch:rules:global",
  SCOPED_RULES: "fn:dispatch:rules:scoped",
  riderLocation: (riderId: string) => `fn:rider:gps:${riderId}`,
};

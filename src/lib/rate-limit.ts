import { NextResponse } from "next/server";
import { getRedisIfConfigured } from "@/lib/suggest/redis";

/**
 * Fixed-window limiter for public routes that send email, create issues, or
 * accept form posts.
 *
 * When Upstash Redis is configured (KV_REST_API_* or UPSTASH_REDIS_REST_*),
 * the window is shared across Vercel instances. When it is not configured,
 * or a Redis command fails, the fallback is an in-memory window on this
 * instance only. On Vercel each serverless instance has its own memory, so
 * that fallback does not cap traffic across instances.
 */

export type RateLimitDecision =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

type Counter = {
  incr: (key: string) => Promise<number>;
  pexpire: (key: string, milliseconds: number) => Promise<unknown>;
  pttl: (key: string) => Promise<number>;
};

const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

export const SUBSCRIBE_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 };
export const SUGGEST_LIMIT = { limit: 5, windowMs: 60 * 60 * 1000 };
export const VOTE_LIMIT = { limit: 30, windowMs: 60 * 60 * 1000 };

export function clientRateLimitKey(request: Request, bucket: string): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const raw =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown";
  const ip = raw.slice(0, 128).replace(/[^\w.:]/g, "") || "unknown";
  return `${bucket}:${ip}`;
}

export function rateLimitResponse(retryAfterSeconds: number) {
  return NextResponse.json(
    { error: "Too many requests" },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
        "Cache-Control": "no-store",
      },
    },
  );
}

export async function consumeFixedWindow(
  counter: Counter,
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): Promise<RateLimitDecision> {
  const windowId = Math.floor(now / windowMs);
  const redisKey = `rl:${key}:${windowId}`;
  const count = await counter.incr(redisKey);
  if (count === 1) {
    await counter.pexpire(redisKey, windowMs);
  }
  if (count > limit) {
    const ttl = await counter.pttl(redisKey);
    const remainingMs = ttl > 0 ? ttl : windowMs;
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)) };
  }
  return { allowed: true };
}

function consumeMemory(key: string, limit: number, windowMs: number, now: number): RateLimitDecision {
  if (memoryBuckets.size > 5000) {
    for (const [bucketKey, bucket] of memoryBuckets) {
      if (now >= bucket.resetAt) memoryBuckets.delete(bucketKey);
    }
  }

  const existing = memoryBuckets.get(key);
  if (!existing || now >= existing.resetAt) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }
  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true };
}

export async function rateLimit(options: {
  key: string;
  limit: number;
  windowMs: number;
  now?: number;
}): Promise<RateLimitDecision> {
  const now = options.now ?? Date.now();
  const redis = getRedisIfConfigured();
  if (redis) {
    try {
      return await consumeFixedWindow(redis, options.key, options.limit, options.windowMs, now);
    } catch (err) {
      const message = err instanceof Error ? err.message : "redis error";
      console.error("[rate-limit] Redis unavailable; using the per-instance window:", message);
    }
  }
  return consumeMemory(options.key, options.limit, options.windowMs, now);
}

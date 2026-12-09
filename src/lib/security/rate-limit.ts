import { NextRequest } from "next/server";

interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  maxBuckets?: number;
}

/**
 * Extracts a client identifier from standard proxy headers for rate limiting.
 */
export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for") || "";
  const first = forwarded.split(",")[0]?.trim();
  return first || req.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Creates a lightweight in-memory sliding-window rate limiter.
 */
export function createRateLimiter({
  windowMs,
  maxRequests,
  maxBuckets = 2000,
}: RateLimiterOptions) {
  const buckets = new Map<string, number[]>();

  return function isRateLimited(clientKey: string): boolean {
    const now = Date.now();
    const windowStart = now - windowMs;
    const active = (buckets.get(clientKey) || []).filter((t) => t > windowStart);

    if (active.length >= maxRequests) {
      buckets.set(clientKey, active);
      return true;
    }

    active.push(now);
    buckets.set(clientKey, active);

    if (buckets.size > maxBuckets) {
      buckets.forEach((timestamps, key) => {
        if (timestamps.every((t) => t <= windowStart)) {
          buckets.delete(key);
        }
      });
    }

    return false;
  };
}

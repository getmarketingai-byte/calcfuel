import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Authorize a Vercel Cron (or other internal) request.
 *
 * Fail closed: a missing or empty `CRON_SECRET`, a missing Authorization
 * header, and a mismatch all reject. Both sides are hashed before
 * `timingSafeEqual` so the compare always sees equal-length digests and
 * does not throw or leak the secret length on a short header.
 */
export function isCronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const header = request.headers.get("authorization");
  if (!header) return false;

  return digestEqual(header, `Bearer ${secret}`);
}

function digestEqual(left: string, right: string): boolean {
  const leftDigest = createHash("sha256").update(left).digest();
  const rightDigest = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

/**
 * Bluesky app password from the environment.
 * Fail closed: a missing value throws before any request is sent.
 */
export function blueskyAppPassword(): string {
  const password = process.env.BLUESKY_APP_PASSWORD;
  if (!password) {
    throw new Error("BLUESKY_APP_PASSWORD is not set");
  }
  return password;
}

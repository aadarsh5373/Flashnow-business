/**
 * Runtime environment guard for production safety.
 * In DEMO_MODE=true local development, safe defaults are allowed.
 * In production (DEMO_MODE !== "true"), missing/default secrets fail loudly.
 */
const DEV_FALLBACKS = new Set([
  "flashnow-dev-secret-change-in-production-min-32-chars",
  "flashnow-otp-salt-dev",
  "flashnow-webhook-hmac-secret-dev",
  "flashnow-cron-secret-dev",
]);

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

export function assertProductionEnv(): { ok: boolean; errors: string[] } {
  if (isDemoMode()) {
    return { ok: true, errors: [] };
  }

  const errors: string[] = [];
  const required = [
    "DATABASE_URL",
    "JWT_SECRET",
    "OTP_SECRET_SALT",
    "WEBHOOK_SECRET",
    "CRON_SECRET",
  ] as const;

  for (const key of required) {
    const val = process.env[key];
    if (!val || val.trim().length === 0) {
      errors.push(`Missing required environment variable: ${key}`);
    } else if (DEV_FALLBACKS.has(val)) {
      errors.push(`Insecure development fallback value used for: ${key}`);
    }
  }

  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
    errors.push("JWT_SECRET must be at least 32 characters in production.");
  }

  return { ok: errors.length === 0, errors };
}

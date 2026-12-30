import crypto from "node:crypto";
import { cookies } from "next/headers";

export const STAFF_COOKIE_NAME = "tidewell_staff_session";

function getAuthSecret(): string {
  return process.env.AUTH_SECRET || "dev-fallback-secret-change-in-prod";
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyStaffCredentials(email: string, password: string): boolean {
  const expectedEmail = (process.env.STAFF_EMAIL || "lena@tidewell.example")
    .trim()
    .toLowerCase();
  const expectedPassword = process.env.STAFF_PASSWORD || "tidewell-staff-2026";
  return (
    safeEqual(email.trim().toLowerCase(), expectedEmail) &&
    safeEqual(password, expectedPassword)
  );
}

export function createSessionToken(email: string): string {
  const payload = `${email}:${Date.now()}`;
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("hex");
  return Buffer.from(`${payload}:${sig}`).toString("base64url");
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf-8");
    const parts = decoded.split(":");
    if (parts.length !== 3) return false;
    const [email, ts, sig] = parts;
    const payload = `${email}:${ts}`;
    const expectedSig = crypto
      .createHmac("sha256", getAuthSecret())
      .update(payload)
      .digest("hex");
    return safeEqual(sig, expectedSig);
  } catch {
    return false;
  }
}

export async function isStaffAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(STAFF_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

// Passcode gate: POST /api/auth sets an httpOnly signed cookie. Unset NONNA_PASSCODE = auth off.
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Context, MiddlewareHandler } from "hono";
import { getSignedCookie, setSignedCookie } from "hono/cookie";
import { dataPath, env } from "./env";

export const COOKIE = "nonna_auth";
const MAX_AGE = 60 * 60 * 24 * 60; // 60 days

function loadSecret(): string {
  const fromEnv = process.env["NONNA_SECRET"];
  if (fromEnv) return fromEnv;
  const p = dataPath(".cookie-secret");
  if (existsSync(p)) return readFileSync(p, "utf8").trim();
  const s = randomBytes(32).toString("hex");
  writeFileSync(p, s, { mode: 0o600 });
  return s;
}
const secret = loadSecret();
/** cookie payload: changes when the passcode changes, so old cookies stop working */
const token = env.passcode ? createHash("sha256").update(`nonna:${env.passcode}`).digest("hex").slice(0, 32) : "";

export const authEnabled = (): boolean => !!env.passcode;

export function checkPasscode(given: string): boolean {
  if (!env.passcode) return true;
  const a = Buffer.from(createHash("sha256").update(given).digest("hex"));
  const b = Buffer.from(createHash("sha256").update(env.passcode).digest("hex"));
  return timingSafeEqual(a, b);
}

export async function grant(c: Context): Promise<void> {
  await setSignedCookie(c, COOKIE, token, secret, {
    httpOnly: true,
    sameSite: "Lax",
    secure: env.isProd,
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function isAuthed(c: Context): Promise<boolean> {
  if (!env.passcode) return true;
  const v = await getSignedCookie(c, secret, COOKIE);
  return v === token;
}

/** guards everything except the listed open paths */
export function requireAuth(open: readonly string[]): MiddlewareHandler {
  return async (c, next) => {
    if (!env.passcode || open.includes(c.req.path)) return next();
    if (await isAuthed(c)) return next();
    return c.json({ error: "passcode required" }, 401);
  };
}

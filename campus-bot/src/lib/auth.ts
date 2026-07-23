/**
 * Autenticación del panel admin sin dependencias externas: usa solo el módulo
 * `crypto` nativo de Node (scrypt para contraseñas + HMAC-SHA256 para el JWT).
 * Evita problemas de empaquetado/tracing de bcryptjs/jsonwebtoken en standalone.
 * Solo para el servidor (Node runtime).
 */
import crypto from "crypto";

function secret(): string {
  return process.env.ADMIN_JWT_SECRET || "";
}

// ---------- Contraseñas (scrypt) ----------
export function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, dk) => {
      if (err) reject(err);
      else resolve(`scrypt$${salt}$${dk.toString("hex")}`);
    });
  });
}

export function verifyPassword(password: string, stored: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!stored || !stored.startsWith("scrypt$")) return resolve(false);
    const [, salt, hash] = stored.split("$");
    crypto.scrypt(password, salt, 64, (err, dk) => {
      if (err) return resolve(false);
      const expected = Buffer.from(hash, "hex");
      resolve(expected.length === dk.length && crypto.timingSafeEqual(expected, dk));
    });
  });
}

// ---------- JWT HS256 ----------
function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export function signJwt(payload: Record<string, unknown>, expiresInSec = 43_200): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSec }));
  const data = `${header}.${body}`;
  const sig = crypto.createHmac("sha256", secret()).update(data).digest("base64url");
  return `${data}.${sig}`;
}

export function verifyJwt(token: string): { sub?: string; email?: string; exp?: number } | null {
  if (!token || !secret()) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [h, b, sig] = parts;
  const expected = crypto.createHmac("sha256", secret()).update(`${h}.${b}`).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(b, "base64url").toString("utf8"));
    if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

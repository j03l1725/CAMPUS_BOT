/**
 * Token firmado para autenticar al participante a lo largo del flujo de evaluacion.
 * Formato: `${participant_id}.${issuedAt}.${base64url(HMAC-SHA256)}`
 *
 * No requiere libreria externa — usa Web Crypto, compatible con Edge runtime.
 */

const ENCODER = new TextEncoder();
const TOKEN_TTL_MS = 1000 * 60 * 60 * 2; // 2 horas

function getSecret(): string {
  const secret = process.env.EVALUACION_TOKEN_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("EVALUACION_TOKEN_SECRET no esta configurado (minimo 16 chars)");
  }
  return secret;
}

function base64urlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function hmac(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    ENCODER.encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, ENCODER.encode(payload));
  return base64urlEncode(new Uint8Array(sig));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signParticipantToken(participantId: string): Promise<string> {
  const issuedAt = Date.now();
  const payload = `${participantId}.${issuedAt}`;
  const sig = await hmac(payload);
  return `${payload}.${sig}`;
}

export async function verifyParticipantToken(
  token: string | undefined | null
): Promise<{ participantId: string; issuedAt: number } | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [participantId, issuedAtStr, sig] = parts;
  const issuedAt = Number(issuedAtStr);
  if (!participantId || !Number.isFinite(issuedAt)) return null;
  if (Date.now() - issuedAt > TOKEN_TTL_MS) return null;
  const expectedSig = await hmac(`${participantId}.${issuedAt}`);
  if (!constantTimeEqual(sig, expectedSig)) return null;
  return { participantId, issuedAt };
}

export const PARTICIPANT_COOKIE = "evaluacion_token";
export const PARTICIPANT_COOKIE_MAX_AGE = TOKEN_TTL_MS / 1000;

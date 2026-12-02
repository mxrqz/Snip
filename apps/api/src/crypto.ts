const ITER = 100_000;
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const derive = (pw: string, salt: Uint8Array<ArrayBuffer>, iter: number) =>
  crypto.subtle
    .importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"])
    .then((k) => crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, k, 256))
    .then((bits) => new Uint8Array(bits));

export const hashPassword = async (pw: string) => {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(await derive(pw, salt, ITER))}`;
};

export const verifyPassword = async (pw: string, stored: string) => {
  const [scheme, iter, salt, hash] = stored.split("$");
  if (scheme !== "pbkdf2" || !iter || !salt || !hash) return false;
  const n = Number(iter);
  if (!Number.isInteger(n) || n < 1 || n > 1_000_000) return false;
  const want = unb64(hash);
  const got = await derive(pw, unb64(salt), n);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
};

export const sha256Hex = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

import { z } from 'zod';
import { APP } from '../../../app.config';
import { db } from '../../db/db';
import { setMeta } from '../../db/repo';

/**
 * Verrou d'affichage : il protège des regards, il ne chiffre pas les données.
 * Le code n'est jamais stocké, seulement une empreinte lente à recalculer.
 */
const ITERATIONS = 300_000;
const MAX_TRIES = 5;
const PAUSE_MS = 30_000;
export const CODE_LENGTH = 4;
/** Absence tolérée avant de redemander le code. */
export const GRACE_MS = 60_000;

const lockSchema = z.object({ salt: z.string(), hash: z.string(), iterations: z.number(), credentialId: z.string().optional() });
const failuresSchema = z.object({ count: z.number(), until: z.number() });
export type LockConfig = z.infer<typeof lockSchema>;

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const decode = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const random = (size: number) => crypto.getRandomValues(new Uint8Array(size));

async function digest(code: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  return encode(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)));
}

/** Le chiffrement du navigateur n'existe qu'en https. */
export const canLock = () => typeof crypto.subtle !== 'undefined';

export async function getLock(): Promise<LockConfig | null> {
  return lockSchema.safeParse((await db.meta.get('lock'))?.value).data ?? null;
}

export async function setCode(code: string) {
  const salt = random(16);
  const current = await getLock();
  await setMeta('lock', { ...current, salt: encode(salt), hash: await digest(code, salt, ITERATIONS), iterations: ITERATIONS });
  await db.meta.delete('lockFailures');
}

export const removeLock = () => db.meta.bulkDelete(['lock', 'lockFailures']);

const getFailures = async () => failuresSchema.safeParse((await db.meta.get('lockFailures'))?.value).data ?? { count: 0, until: 0 };

export type CodeResult = { ok: true } | { ok: false; waitMs: number };

/** Après cinq erreurs, trente secondes d'attente entre deux séries d'essais. */
export async function checkCode(code: string, now = Date.now()): Promise<CodeResult> {
  const lock = await getLock();
  if (!lock) return { ok: true };
  const failures = await getFailures();
  if (failures.until > now) return { ok: false, waitMs: failures.until - now };
  if ((await digest(code, decode(lock.salt), lock.iterations)) === lock.hash) {
    await db.meta.delete('lockFailures');
    return { ok: true };
  }
  const count = failures.count + 1;
  const blocked = count >= MAX_TRIES;
  await setMeta('lockFailures', { count: blocked ? 0 : count, until: blocked ? now + PAUSE_MS : 0 });
  return { ok: false, waitMs: blocked ? PAUSE_MS : 0 };
}

// Face ID, Touch ID, empreinte : fournis par l'appareil via WebAuthn, sans serveur.

export async function hasBiometrics(): Promise<boolean> {
  try {
    return typeof PublicKeyCredential !== 'undefined' && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

export async function enableBiometrics(): Promise<boolean> {
  const lock = await getLock();
  if (!lock) return false;
  try {
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge: random(32),
        rp: { name: APP.name },
        user: { id: random(16), name: APP.name, displayName: APP.name },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60_000,
      },
    });
    if (!(credential instanceof PublicKeyCredential)) return false;
    await setMeta('lock', { ...lock, credentialId: encode(new Uint8Array(credential.rawId)) });
    return true;
  } catch {
    return false;
  }
}

export async function disableBiometrics() {
  const lock = await getLock();
  if (!lock) return;
  const { credentialId: _, ...rest } = lock;
  await setMeta('lock', rest);
}

export async function unlockWithBiometrics(credentialId: string): Promise<boolean> {
  try {
    const result = await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        allowCredentials: [{ type: 'public-key', id: decode(credentialId), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    if (result) await db.meta.delete('lockFailures');
    return result !== null;
  } catch {
    return false;
  }
}

/** Code oublié : seule issue, repartir d'une appli vide. */
export async function eraseEverything() {
  await db.delete();
  location.hash = '';
  location.reload();
}

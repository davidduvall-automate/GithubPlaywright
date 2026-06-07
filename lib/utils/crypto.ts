/**
 * Encrypt / Decrypt secrets for .env files.
 *
 * Usage:
 *   Encrypt:  npx ts-node lib/crypto.ts encrypt "MyPlainTextPassword"
 *   Decrypt:  npx ts-node lib/crypto.ts decrypt "enc:<hex>"
 *
 * The master key is read from the ENV_SECRET_KEY environment variable.
 * On CI, set ENV_SECRET_KEY as a pipeline secret.
 * Locally, export it in your shell profile or pass it inline:
 *   ENV_SECRET_KEY=my-master-key npx ts-node lib/crypto.ts encrypt "password123"
 *
 * Encrypted values are prefixed with "enc:" so the framework knows to decrypt them.
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH  = 32;
const IV_LENGTH   = 16;
const AUTH_TAG_LENGTH = 16;
const SALT = 'gtz-poc-test-salt'; // Static salt — acceptable for test credential encryption

function deriveKey(masterKey: string): Buffer {
  return scryptSync(masterKey, SALT, KEY_LENGTH);
}

function getMasterKey(): string {
  return process.env.ENV_SECRET_KEY || '';
}

/** Encrypt a plain-text value. Returns "enc:<iv>:<authTag>:<cipherText>" */
export function encrypt(plainText: string, masterKey?: string): string {
  const key = deriveKey(masterKey ?? getMasterKey());
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `enc:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/** Decrypt a value produced by encrypt(). Expects "enc:<iv>:<authTag>:<cipherText>" */
export function decrypt(encryptedValue: string, masterKey?: string): string {
  if (!encryptedValue.startsWith('enc:')) {
    return encryptedValue; // Not encrypted — return as-is
  }

  const resolvedKey = masterKey ?? getMasterKey();
  if (!resolvedKey) {
    // No master key available — return raw value so tests can still run
    // (they'll fail at the application level with wrong credentials, not here)
    return encryptedValue;
  }

  const parts = encryptedValue.slice(4).split(':');
  if (parts.length !== 3) {
    console.warn('[crypto] Invalid encrypted value format — returning as-is.');
    return encryptedValue;
  }

  const [ivHex, authTagHex, cipherTextHex] = parts;
  const key = deriveKey(resolvedKey);
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const cipherText = Buffer.from(cipherTextHex, 'hex');

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return decipher.update(cipherText).toString('utf8') + decipher.final('utf8');
}

/** Resolve a value — decrypts if it starts with "enc:", otherwise returns as-is */
export function resolveSecret(value: string): string {
  if (!value || !value.startsWith('enc:')) return value;
  return decrypt(value);
}

// ── CLI ─────────────────────────────────────────────────

if (require.main === module) {
  const [, , command, value] = process.argv;

  if (!command || !value || !['encrypt', 'decrypt'].includes(command)) {
    console.log('Usage:');
    console.log('  Encrypt: ENV_SECRET_KEY="key" npx ts-node lib/crypto.ts encrypt "plain-text"');
    console.log('  Decrypt: ENV_SECRET_KEY="key" npx ts-node lib/crypto.ts decrypt "enc:..."');
    process.exit(1);
  }

  if (command === 'encrypt') {
    console.log(encrypt(value));
  } else {
    console.log(decrypt(value));
  }
}

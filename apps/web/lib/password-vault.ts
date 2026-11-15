import crypto from "crypto";
import bcrypt from "bcryptjs";

const ALGORITHM = "aes-256-gcm";
const VAULT_KDF_SALT = "genalpha-omr-password-vault-kdf-v2";

const KNOWN_WEAK_DEV_SECRETS = new Set([
    "schmgt-director-password-vault-key-v2",
    "fallback_secret_for_local_dev_12345",
    "genalpha_omr_nextauth_secret_local_dev_2026",
    "genalpha-omr-ed25519-signing-key",
    "secret",
    "changeme",
]);

/**
 * Use cost factor 12 in production and 10 in local development so password
 * digests across all user roles maintain adequate key-stretching strength.
 */
export const PASSWORD_BCRYPT_ROUNDS =
    process.env.NODE_ENV === "production" ? 12 : 10;

let cachedSecretInput: string | null = null;
let cachedDerivedKeyV2: Buffer | null = null;

function isStrongProductionSecret(secret?: string): secret is string {
    if (!secret) return false;
    const trimmed = secret.trim();
    return trimmed.length >= 16 && !KNOWN_WEAK_DEV_SECRETS.has(trimmed);
}

function getVaultSecret(): string {
    const configured =
        process.env.PASSWORD_VAULT_SECRET?.trim() ||
        process.env.NEXTAUTH_SECRET?.trim();

    if (process.env.NODE_ENV === "production") {
        if (!isStrongProductionSecret(configured)) {
            throw new Error(
                "Security configuration error: PASSWORD_VAULT_SECRET or NEXTAUTH_SECRET must be set to a strong secret (minimum 16 characters) in production."
            );
        }
        return configured;
    }

    return configured || "schmgt-director-password-vault-key-v2";
}

function getVaultKeyV2(): Buffer {
    const secret = getVaultSecret();
    if (cachedSecretInput === secret && cachedDerivedKeyV2) {
        return cachedDerivedKeyV2;
    }

    const derived = crypto.scryptSync(secret, VAULT_KDF_SALT, 32, {
        N: 16384,
        r: 8,
        p: 1,
    });
    cachedSecretInput = secret;
    cachedDerivedKeyV2 = derived;
    return derived;
}

function getLegacyVaultKeyV1(): Buffer {
    const secret = getVaultSecret();
    return crypto.createHash("sha256").update(secret).digest();
}

/**
 * Hashes a plaintext password using bcrypt with production-grade work factor.
 */
export async function hashUserPassword(plainText: string): Promise<string> {
    if (!plainText) {
        throw new Error("Password cannot be empty.");
    }
    return bcrypt.hash(plainText, PASSWORD_BCRYPT_ROUNDS);
}

/**
 * Verifies a plaintext password against a stored bcrypt hash.
 */
export async function verifyUserPassword(
    plainText: string,
    hashedPassword?: string | null
): Promise<boolean> {
    if (!plainText || !hashedPassword) return false;
    return bcrypt.compare(plainText, hashedPassword);
}

/**
 * Generates a cryptographically random temporary password using `crypto.randomInt`.
 */
export function generateSecureTempPassword(length = 10): string {
    const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const lower = "abcdefghijkmnopqrstuvwxyz";
    const digits = "23456789";
    const symbols = "@$!%*?&";
    const all = upper + lower + digits + symbols;

    const targetLen = Math.max(8, length);
    const chars: string[] = [
        upper[crypto.randomInt(upper.length)]!,
        lower[crypto.randomInt(lower.length)]!,
        digits[crypto.randomInt(digits.length)]!,
        symbols[crypto.randomInt(symbols.length)]!,
    ];

    for (let i = chars.length; i < targetLen; i++) {
        chars.push(all[crypto.randomInt(all.length)]!);
    }

    // Fisher-Yates shuffle using crypto.randomInt
    for (let i = chars.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        const tmp = chars[i]!;
        chars[i] = chars[j]!;
        chars[j] = tmp;
    }

    return chars.join("");
}

/**
 * Encrypts a password with AES-256-GCM using a domain-separated scrypt key (`v2:iv:tag:cipher`).
 */
export function encryptPassword(plainText: string): string {
    if (!plainText) return "";
    const iv = crypto.randomBytes(12);
    const key = getVaultKeyV2();
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `v2:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts AES-256-GCM password payloads (supports both v2 scrypt and legacy v1 sha256 formats).
 */
export function decryptPassword(payload?: string | null): string | null {
    if (!payload) return null;
    try {
        const parts = payload.split(":");

        if (parts.length === 4 && parts[0] === "v2") {
            const [, ivHex, authTagHex, encryptedHex] = parts;
            if (!ivHex || !authTagHex || !encryptedHex) return null;

            const iv = Buffer.from(ivHex, "hex");
            const authTag = Buffer.from(authTagHex, "hex");
            const encrypted = Buffer.from(encryptedHex, "hex");
            const key = getVaultKeyV2();

            const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
            decipher.setAuthTag(authTag);
            const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
            return decrypted.toString("utf8");
        }

        if (parts.length === 3) {
            const [ivHex, authTagHex, encryptedHex] = parts;
            if (!ivHex || !authTagHex || !encryptedHex) return null;

            const iv = Buffer.from(ivHex, "hex");
            const authTag = Buffer.from(authTagHex, "hex");
            const encrypted = Buffer.from(encryptedHex, "hex");
            const key = getLegacyVaultKeyV1();

            const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
            decipher.setAuthTag(authTag);
            const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
            return decrypted.toString("utf8");
        }

        return null;
    } catch {
        return null;
    }
}

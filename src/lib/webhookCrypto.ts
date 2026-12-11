import crypto from 'node:crypto';

export interface WebhookVerificationResult {
  valid: boolean;
  reason?: string;
  computedHex?: string;
}

export function computeHmacSha256Hex(rawBody: Buffer | string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

/**
 * Vérification cryptographique temps-constant d'une signature webhook HMAC-SHA256.
 * Accepte soit un hexadécimal brut, soit le format préfixé "sha256=<hex>" ou "t=...,v1=<hex>".
 */
export function verifyHmacSha256Signature(params: {
  rawBody: Buffer | string;
  signatureHeader: string | undefined;
  secret: string;
}): WebhookVerificationResult {
  const { rawBody, signatureHeader, secret } = params;
  if (!secret || secret.trim().length < 8) {
    return { valid: false, reason: 'Secret webhook non configuré sur le serveur.' };
  }
  if (!signatureHeader || !signatureHeader.trim()) {
    return { valid: false, reason: 'En-tête de signature webhook absent.' };
  }

  let candidateHex = signatureHeader.trim();
  if (candidateHex.startsWith('sha256=')) {
    candidateHex = candidateHex.slice(7);
  } else if (candidateHex.includes('v1=')) {
    const match = candidateHex.match(/v1=([a-fA-F0-9]{64})/);
    candidateHex = match ? match[1] : candidateHex;
  }

  if (!/^[a-fA-F0-9]{64}$/.test(candidateHex)) {
    return { valid: false, reason: 'Format de signature hexadécimal invalide.' };
  }

  const expectedHex = computeHmacSha256Hex(rawBody, secret);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const candidateBuf = Buffer.from(candidateHex, 'hex');

  if (expectedBuf.length !== candidateBuf.length) {
    return { valid: false, reason: 'Longueur de signature non concordante.' };
  }

  const match = crypto.timingSafeEqual(expectedBuf, candidateBuf);
  return {
    valid: match,
    reason: match ? undefined : 'Signature HMAC-SHA256 invalide.',
    computedHex: expectedHex,
  };
}

export class IdempotencyStore {
  private seen = new Map<string, { processedAt: string; result: unknown }>();
  private maxEntries: number;

  constructor(maxEntries = 2000) {
    this.maxEntries = maxEntries;
  }

  has(key: string): boolean {
    return this.seen.has(key);
  }

  get(key: string) {
    return this.seen.get(key);
  }

  record(key: string, result: unknown) {
    if (this.seen.size >= this.maxEntries) {
      const oldestKey = this.seen.keys().next().value;
      if (oldestKey) this.seen.delete(oldestKey);
    }
    this.seen.set(key, { processedAt: new Date().toISOString(), result });
  }
}

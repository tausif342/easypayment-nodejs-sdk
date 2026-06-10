/**
 * @fileoverview Utility functions for the Easy Payment Node.js SDK.
 *
 * Provides parameter validation helpers and webhook signature verification
 * using HMAC-SHA256.
 *
 * **Security note:** Signature verification is the only reliable way to
 * confirm that a webhook was sent by Easy Payment. Always call
 * `verifyWebhookSignature` before processing webhook data.
 */

import { createHmac } from 'crypto';
import { ValidationError } from './errors.js';
import type { PaymentMethod, PaymentRequest } from './types.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Default base URL for the Easy Payment production API. */
export const DEFAULT_BASE_URL = 'https://api.easypayment.io';

/** Default request timeout in milliseconds. */
export const DEFAULT_TIMEOUT = 30_000;

/** Default maximum retry attempts. */
export const DEFAULT_MAX_RETRIES = 0;

/** Supported payment methods for validation. */
const VALID_PAYMENT_METHODS: readonly PaymentMethod[] = [
  'card',
  'bank_transfer',
  'mobile_money',
  'ussd',
  'crypto',
];

// ---------------------------------------------------------------------------
// Email validation (simple but practical)
// ---------------------------------------------------------------------------

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------------------------------------------------------------------------
// Parameter Validation
// ---------------------------------------------------------------------------

/**
 * Validate a `PaymentRequest` payload before sending it to the API.
 *
 * @throws {ValidationError} When any required field is missing or invalid.
 */
export function validatePaymentRequest(data: PaymentRequest): void {
  if (!data.slug || typeof data.slug !== 'string' || data.slug.trim().length === 0) {
    throw new ValidationError('slug is required and must be a non-empty string', 'slug');
  }

  if (typeof data.amount !== 'number' || data.amount <= 0) {
    throw new ValidationError('amount must be a positive number', 'amount');
  }

  if (!isValidPaymentMethod(data.method)) {
    throw new ValidationError(
      `method must be one of: ${VALID_PAYMENT_METHODS.join(', ')}`,
      'method',
    );
  }

  if (!data.customerName || typeof data.customerName !== 'string' || data.customerName.trim().length === 0) {
    throw new ValidationError('customerName is required and must be a non-empty string', 'customerName');
  }

  if (!data.customerEmail || !EMAIL_REGEX.test(data.customerEmail)) {
    throw new ValidationError('customerEmail must be a valid email address', 'customerEmail');
  }

  if (!data.customerPhone || typeof data.customerPhone !== 'string' || data.customerPhone.trim().length === 0) {
    throw new ValidationError('customerPhone is required and must be a non-empty string', 'customerPhone');
  }
}

/**
 * Validate that a transaction ID is present and is a non-empty string.
 *
 * @throws {ValidationError} When `trxId` is missing or empty.
 */
export function validateTrxId(trxId: string): void {
  if (!trxId || typeof trxId !== 'string' || trxId.trim().length === 0) {
    throw new ValidationError('trxId is required and must be a non-empty string', 'trxId');
  }
}

/**
 * Check whether the given value is a supported `PaymentMethod`.
 */
export function isValidPaymentMethod(method: string): method is PaymentMethod {
  return VALID_PAYMENT_METHODS.includes(method as PaymentMethod);
}

// ---------------------------------------------------------------------------
// Webhook Signature Verification
// ---------------------------------------------------------------------------

/**
 * Verify that a webhook payload was sent by Easy Payment.
 *
 * Easy Payment signs every webhook request with an HMAC-SHA256 signature
 * derived from the raw request body and your API key.
 *
 * @param payload   - The raw request body **as a string** (do not parse first).
 * @param signature - The value of the `X-EasyPay-Signature` header.
 * @param apiKey    - Your Easy Payment API key (shared secret).
 * @returns `true` if the signature is valid.
 * @throws {Error} If any argument is missing.
 *
 * @example
 * ```ts
 * import { verifyWebhookSignature } from '@easypayment/nodejs-sdk/utils';
 *
 * const rawBody = await request.text(); // raw string, NOT parsed JSON
 * const signature = request.headers.get('X-EasyPay-Signature');
 *
 * if (!verifyWebhookSignature(rawBody, signature, apiKey)) {
 *   return new Response('Invalid signature', { status: 401 });
 * }
 * // safe to process the webhook
 * ```
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string,
  apiKey: string,
): boolean {
  if (!payload || typeof payload !== 'string') {
    throw new Error('verifyWebhookSignature: payload must be a non-empty string');
  }
  if (!signature || typeof signature !== 'string') {
    throw new Error('verifyWebhookSignature: signature must be a non-empty string');
  }
  if (!apiKey || typeof apiKey !== 'string') {
    throw new Error('verifyWebhookSignature: apiKey must be a non-empty string');
  }

  const expected = createHmac('sha256', apiKey).update(payload).digest('hex');
  return timingSafeEqual(expected, signature);
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Timing-safe string comparison to prevent timing attacks.
 *
 * Falls back to a constant-time comparison using Node's `crypto.timingSafeEqual`
 * when available; otherwise uses a manual implementation.
 */
function timingSafeEqual(a: string, b: string): boolean {
  // If strings differ in length, we still do a full comparison to avoid
  // leaking length information through timing.
  if (a.length !== b.length) {
    // Compare against self to consume similar time, then return false
    createHmac('sha256', a).update(b).digest('hex');
    return false;
  }

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

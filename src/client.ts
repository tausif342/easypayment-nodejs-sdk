/**
 * @fileoverview EasyPaymentClient – the main entry point for the Easy Payment Node.js SDK.
 *
 * Provides methods to create payments, verify payment status, request refunds,
 * and verify webhook signatures.  All methods are async and return typed
 * responses.
 *
 * ### Quick start
 * ```ts
 * import { EasyPaymentClient } from '@easypayment/nodejs-sdk';
 *
 * const client = new EasyPaymentClient('merchant_123', 'sk_live_xxx');
 * const payment = await client.createPayment({
 *   slug: 'ORDER-001',
 *   amount: 5000,            // 50.00 in smallest currency unit
 *   method: 'card',
 *   customerName: 'Jane Doe',
 *   customerEmail: 'jane@example.com',
 *   customerPhone: '+2348000000000',
 * });
 * console.log(payment.trxId);
 * ```
 */

import { ApiError, EasyPaymentError, ValidationError } from './errors.js';
import type {
  ClientConfig,
  PaymentRequest,
  PaymentResponse,
  RefundRequest,
  RefundResponse,
  VerificationResponse,
  WebhookPayload,
} from './types.js';
import {
  DEFAULT_BASE_URL,
  DEFAULT_MAX_RETRIES,
  DEFAULT_TIMEOUT,
  validatePaymentRequest,
  validateTrxId,
  verifyWebhookSignature,
} from './utils.js';

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

export class EasyPaymentClient {
  private readonly merchantId: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly defaultHeaders: Record<string, string>;
  private readonly timeout: number;
  private readonly maxRetries: number;

  // -----------------------------------------------------------------------
  // Construction
  // -----------------------------------------------------------------------

  /**
   * Create a new Easy Payment client instance.
   *
   * @param merchantId - Your Easy Payment merchant ID.
   * @param apiKey     - Your Easy Payment API key (secret key).
   * @param baseUrl    - Optional base URL override (useful for testing).
   *
   * @example
   * ```ts
   * // Production
   * const client = new EasyPaymentClient('merchant_123', 'sk_live_xxx');
   *
   * // Sandbox
   * const client = new EasyPaymentClient('merchant_123', 'sk_test_xxx', 'https://sandbox.api.easypayment.io');
   * ```
   */
  constructor(merchantId: string, apiKey: string, baseUrl?: string);

  /**
   * Create a new Easy Payment client instance using a config object.
   *
   * @param config - Full client configuration object.
   */
  constructor(config: ClientConfig);

  // Implementation signature (not visible to consumers)
  constructor(
    merchantIdOrConfig: string | ClientConfig,
    apiKey?: string,
    baseUrl?: string,
  ) {
    if (typeof merchantIdOrConfig === 'object') {
      const config = merchantIdOrConfig;
      this.merchantId = config.merchantId;
      this.apiKey = config.apiKey;
      this.baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
      this.defaultHeaders = config.defaultHeaders ?? {};
      this.timeout = config.timeout ?? DEFAULT_TIMEOUT;
      this.maxRetries = config.maxRetries ?? DEFAULT_MAX_RETRIES;
    } else {
      this.merchantId = merchantIdOrConfig;
      this.apiKey = apiKey ?? '';
      this.baseUrl = (baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
      this.defaultHeaders = {};
      this.timeout = DEFAULT_TIMEOUT;
      this.maxRetries = DEFAULT_MAX_RETRIES;
    }

    // Basic sanity checks
    if (!this.merchantId) {
      throw new ValidationError('merchantId is required', 'merchantId');
    }
    if (!this.apiKey) {
      throw new ValidationError('apiKey is required', 'apiKey');
    }
  }

  // -----------------------------------------------------------------------
  // Payment Creation
  // -----------------------------------------------------------------------

  /**
   * Create a new payment.
   *
   * Calls `POST /api/pay/create` with the provided payment details.
   *
   * @param data - The payment request payload.
   * @returns The payment response containing `trxId`, `paymentUrl`, etc.
   * @throws {ValidationError} If required fields are missing or invalid.
   * @throws {ApiError} If the gateway returns a non-2xx response.
   *
   * @example
   * ```ts
   * const payment = await client.createPayment({
   *   slug: 'ORDER-001',
   *   amount: 5000,
   *   method: 'card',
   *   customerName: 'Jane Doe',
   *   customerEmail: 'jane@example.com',
   *   customerPhone: '+2348000000000',
   * });
   * console.log(payment.trxId);       // "TRX-abc123"
   * console.log(payment.paymentUrl);   // redirect customer here
   * ```
   */
  async createPayment(data: PaymentRequest): Promise<PaymentResponse> {
    validatePaymentRequest(data);

    return this.request<PaymentResponse>('POST', '/api/pay/create', {
      merchantId: this.merchantId,
      ...data,
    });
  }

  // -----------------------------------------------------------------------
  // Payment Verification
  // -----------------------------------------------------------------------

  /**
   * Verify the status of a payment.
   *
   * Calls `GET /api/pay/verify/{trxId}`.
   *
   * @param trxId - The transaction ID returned by `createPayment`.
   * @returns The verification response with current payment status.
   * @throws {ValidationError} If `trxId` is missing.
   * @throws {ApiError} If the gateway returns a non-2xx response.
   *
   * @example
   * ```ts
   * const result = await client.verifyPayment('TRX-abc123');
   * if (result.status === 'success') {
   *   // fulfill order
   * }
   * ```
   */
  async verifyPayment(trxId: string): Promise<VerificationResponse> {
    validateTrxId(trxId);

    return this.request<VerificationResponse>(
      'GET',
      `/api/pay/verify/${encodeURIComponent(trxId)}`,
    );
  }

  // -----------------------------------------------------------------------
  // Refund
  // -----------------------------------------------------------------------

  /**
   * Request a refund for a payment.
   *
   * Calls `POST /api/pay/refund` with the transaction ID and optional
   * partial refund details.
   *
   * @param data - Refund request containing `trxId` and optional `amount` / `reason`.
   * @returns The refund response with `refundId` and updated status.
   * @throws {ValidationError} If `trxId` is missing.
   * @throws {ApiError} If the gateway returns a non-2xx response.
   *
   * @example
   * ```ts
   * // Full refund
   * const refund = await client.refundPayment({ trxId: 'TRX-abc123' });
   *
   * // Partial refund
   * const partial = await client.refundPayment({
   *   trxId: 'TRX-abc123',
   *   amount: 2000,
   *   reason: 'Partial return',
   * });
   * ```
   */
  async refundPayment(data: RefundRequest): Promise<RefundResponse> {
    validateTrxId(data.trxId);

    if (data.amount !== undefined && data.amount <= 0) {
      throw new ValidationError('refund amount must be a positive number', 'amount');
    }

    return this.request<RefundResponse>('POST', '/api/pay/refund', {
      merchantId: this.merchantId,
      trxId: data.trxId,
      ...(data.amount !== undefined && { amount: data.amount }),
      ...(data.reason && { reason: data.reason }),
    });
  }

  // -----------------------------------------------------------------------
  // Webhook Signature Verification
  // -----------------------------------------------------------------------

  /**
   * Verify the signature of an incoming webhook.
   *
   * Uses HMAC-SHA256 to ensure the webhook was sent by Easy Payment
   * and has not been tampered with.
   *
   * @param payload   - The **raw** request body as a string.
   * @param signature - The value of the `X-EasyPay-Signature` header.
   * @returns `true` if the signature is valid, `false` otherwise.
   *
   * @example
   * ```ts
   * // Express.js
   * app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
   *   const rawBody = req.body.toString();
   *   const signature = req.headers['x-easypay-signature'] as string;
   *
   *   if (!client.verifyWebhookSignature(rawBody, signature)) {
   *     return res.status(401).send('Invalid signature');
   *   }
   *
   *   const event = JSON.parse(rawBody) as WebhookPayload;
   *   // process event safely
   *   res.json({ received: true });
   * });
   * ```
   */
  verifyWebhookSignature(payload: string, signature: string): boolean {
    return verifyWebhookSignature(payload, signature, this.apiKey);
  }

  // -----------------------------------------------------------------------
  // Internal HTTP helper
  // -----------------------------------------------------------------------

  /**
   * Make an authenticated HTTP request to the Easy Payment API.
   *
   * Handles authentication headers, JSON serialisation, timeout, retry,
   * and error normalisation.
   */
  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-Merchant-Id': this.merchantId,
      'X-Api-Key': this.apiKey,
      ...this.defaultHeaders,
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    let lastError: Error | null = null;
    const attempts = this.maxRetries + 1;

    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const fetchOptions: RequestInit = {
          method,
          headers,
          signal: controller.signal,
        };

        if (method === 'POST' && body) {
          fetchOptions.body = JSON.stringify(body);
        }

        const response = await fetch(url, fetchOptions);
        const responseBody = await response.text();

        let parsed: unknown;
        try {
          parsed = JSON.parse(responseBody);
        } catch {
          parsed = responseBody;
        }

        if (!response.ok) {
          const message =
            typeof parsed === 'object' && parsed !== null && 'message' in parsed
              ? String((parsed as { message: unknown }).message)
              : `Easy Payment API error: ${response.status}`;

          throw new ApiError(message, response.status, parsed);
        }

        return parsed as T;
      } catch (error: unknown) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // Only retry on network errors or 5xx responses – not on 4xx or validation errors
        if (
          error instanceof ApiError &&
          error.statusCode >= 400 &&
          error.statusCode < 500
        ) {
          throw error;
        }

        if (error instanceof ValidationError) {
          throw error;
        }

        // If we've exhausted retries, throw
        if (attempt === attempts) {
          if (error instanceof ApiError) {
            throw error;
          }
          throw new EasyPaymentError(
            `Request failed after ${attempts} attempt(s): ${lastError.message}`,
            'REQUEST_FAILED',
          );
        }

        // Exponential back-off: 500ms, 1s, 2s …
        const backoff = Math.min(500 * 2 ** (attempt - 1), 5_000);
        await sleep(backoff);
      } finally {
        clearTimeout(timeoutId);
      }
    }

    // Unreachable, but TypeScript needs it
    throw new EasyPaymentError('Unexpected error', 'UNEXPECTED_ERROR');
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Sleep for the given number of milliseconds. */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

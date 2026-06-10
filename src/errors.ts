/**
 * @fileoverview Custom error classes for the Easy Payment Node.js SDK.
 *
 * The SDK throws a hierarchy of errors so that consumers can differentiate
 * between validation issues, API-level failures, and webhook signature
 * problems without inspecting message strings.
 *
 * Usage:
 * ```ts
 * try {
 *   await client.createPayment({ ... });
 * } catch (err) {
 *   if (err instanceof ValidationError) {
 *     // handle bad input
 *   } else if (err instanceof ApiError) {
 *     // handle gateway error with status code
 *   }
 * }
 * ```
 */

// ---------------------------------------------------------------------------
// Base Error
// ---------------------------------------------------------------------------

/**
 * Base error class for all Easy Payment SDK errors.
 *
 * All other SDK errors extend this class, so `instanceof EasyPaymentError`
 * will catch any SDK-thrown error.
 */
export class EasyPaymentError extends Error {
  /** A machine-readable error code. */
  public readonly code: string;

  constructor(message: string, code: string = 'GENERIC_ERROR') {
    super(message);
    this.name = 'EasyPaymentError';
    this.code = code;

    // Maintain proper prototype chain for instanceof checks (TS + ES5 compat)
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ---------------------------------------------------------------------------
// Validation Error
// ---------------------------------------------------------------------------

/**
 * Thrown when a method receives invalid or missing parameters before
 * making any network request.
 *
 * Example: calling `createPayment` without a required `slug`.
 */
export class ValidationError extends EasyPaymentError {
  /** The name of the field that failed validation. */
  public readonly field: string;

  constructor(message: string, field: string) {
    super(message, 'VALIDATION_ERROR');
    this.name = 'ValidationError';
    this.field = field;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ---------------------------------------------------------------------------
// API Error
// ---------------------------------------------------------------------------

/**
 * Thrown when the Easy Payment gateway responds with a non-2xx status code
 * or when the response body indicates a failure.
 */
export class ApiError extends EasyPaymentError {
  /** HTTP status code returned by the gateway. */
  public readonly statusCode: number;
  /** The response body (parsed if JSON, raw string otherwise). */
  public readonly responseBody: unknown;

  constructor(
    message: string,
    statusCode: number,
    responseBody?: unknown,
    code: string = 'API_ERROR',
  ) {
    super(message, code);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.responseBody = responseBody;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ---------------------------------------------------------------------------
// Webhook Error
// ---------------------------------------------------------------------------

/**
 * Thrown when webhook signature verification fails or the webhook
 * payload cannot be processed.
 */
export class WebhookError extends EasyPaymentError {
  constructor(message: string, code: string = 'WEBHOOK_ERROR') {
    super(message, code);
    this.name = 'WebhookError';

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * @fileoverview Main entry point for the Easy Payment Node.js SDK.
 *
 * Re-exports the client class, types, errors, and utility functions so
 * consumers can import everything from the package root.
 *
 * ```ts
 * import { EasyPaymentClient, ApiError, type PaymentRequest } from '@easypayment/nodejs-sdk';
 * ```
 */

// Client
export { EasyPaymentClient } from './client.js';

// Types
export type {
  ClientConfig,
  PaymentMethod,
  PaymentRequest,
  PaymentResponse,
  PaymentStatus,
  RefundRequest,
  RefundResponse,
  VerificationResponse,
  WebhookEventType,
  WebhookPayload,
} from './types.js';

// Errors
export {
  EasyPaymentError,
  ValidationError,
  ApiError,
  WebhookError,
} from './errors.js';

// Utilities (also available for direct import)
export {
  verifyWebhookSignature,
  validatePaymentRequest,
  validateTrxId,
  isValidPaymentMethod,
} from './utils.js';

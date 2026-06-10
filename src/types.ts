/**
 * @fileoverview TypeScript type definitions for the Easy Payment Node.js SDK.
 *
 * Defines all request/response interfaces, configuration types,
 * webhook payloads, and enum-like constants used throughout the SDK.
 */

// ---------------------------------------------------------------------------
// Client Configuration
// ---------------------------------------------------------------------------

/**
 * Configuration options for the EasyPaymentClient.
 */
export interface ClientConfig {
  /** Your Easy Payment merchant ID (required). */
  merchantId: string;
  /** Your Easy Payment API key (required). */
  apiKey: string;
  /** Base URL of the Easy Payment API. Defaults to the production endpoint. */
  baseUrl?: string;
  /** Custom HTTP headers to include with every request. */
  defaultHeaders?: Record<string, string>;
  /** Request timeout in milliseconds. Default: 30 000. */
  timeout?: number;
  /** Maximum number of automatic retries on transient failures. Default: 0. */
  maxRetries?: number;
}

// ---------------------------------------------------------------------------
// Payment Creation
// ---------------------------------------------------------------------------

/**
 * The payment method used for the transaction.
 */
export type PaymentMethod = 'card' | 'bank_transfer' | 'mobile_money' | 'ussd' | 'crypto';

/**
 * Request payload sent to `POST /api/pay/create`.
 */
export interface PaymentRequest {
  /** A unique slug / reference you assign to identify this payment. */
  slug: string;
  /** Payment amount in the smallest currency unit (e.g. cents). Must be > 0. */
  amount: number;
  /** The payment method the customer will use. */
  method: PaymentMethod;
  /** Full name of the customer. */
  customerName: string;
  /** Email address of the customer. */
  customerEmail: string;
  /** Phone number of the customer (international format recommended). */
  customerPhone: string;
  /** Optional metadata to attach to the payment. */
  metadata?: Record<string, unknown>;
}

/**
 * Response returned from `POST /api/pay/create`.
 */
export interface PaymentResponse {
  /** Whether the request was successful. */
  success: boolean;
  /** Human-readable message from the gateway. */
  message: string;
  /** The unique transaction ID assigned by Easy Payment. */
  trxId: string;
  /** The payment slug you provided. */
  slug: string;
  /** Authorisation / checkout URL the customer should be redirected to. */
  paymentUrl?: string;
  /** Current status of the payment. */
  status: PaymentStatus;
}

// ---------------------------------------------------------------------------
// Payment Verification
// ---------------------------------------------------------------------------

/**
 * Possible states of a payment.
 */
export type PaymentStatus =
  | 'pending'
  | 'processing'
  | 'success'
  | 'failed'
  | 'refunded'
  | 'partially_refunded'
  | 'cancelled';

/**
 * Response returned from `GET /api/pay/verify/{trxId}`.
 */
export interface VerificationResponse {
  /** Whether the verification request was successful. */
  success: boolean;
  /** Human-readable message. */
  message: string;
  /** The transaction ID. */
  trxId: string;
  /** The slug / reference provided during creation. */
  slug: string;
  /** Current status of the payment. */
  status: PaymentStatus;
  /** The payment amount (smallest currency unit). */
  amount: number;
  /** Currency code (e.g. "NGN", "USD"). */
  currency?: string;
  /** Payment method used. */
  method?: PaymentMethod;
  /** Timestamp of when the payment was created (ISO 8601). */
  createdAt?: string;
  /** Timestamp of when the payment was last updated (ISO 8601). */
  updatedAt?: string;
}

// ---------------------------------------------------------------------------
// Refund
// ---------------------------------------------------------------------------

/**
 * Request payload sent to `POST /api/pay/refund`.
 */
export interface RefundRequest {
  /** The transaction ID to refund. */
  trxId: string;
  /** Optional refund amount (partial refund). Defaults to full amount. */
  amount?: number;
  /** Optional reason for the refund. */
  reason?: string;
}

/**
 * Response returned from `POST /api/pay/refund`.
 */
export interface RefundResponse {
  /** Whether the refund request was accepted. */
  success: boolean;
  /** Human-readable message. */
  message: string;
  /** The original transaction ID. */
  trxId: string;
  /** A unique refund reference ID. */
  refundId: string;
  /** Current status of the payment after refund initiation. */
  status: PaymentStatus;
}

// ---------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------

/**
 * Event types delivered via webhooks.
 */
export type WebhookEventType =
  | 'payment.success'
  | 'payment.failed'
  | 'payment.pending'
  | 'refund.success'
  | 'refund.failed';

/**
 * Payload delivered by Easy Payment to your webhook endpoint.
 */
export interface WebhookPayload {
  /** The type of event that occurred. */
  event: WebhookEventType;
  /** The transaction ID associated with the event. */
  trxId: string;
  /** The slug / reference you provided. */
  slug: string;
  /** Current payment status. */
  status: PaymentStatus;
  /** Payment amount (smallest currency unit). */
  amount: number;
  /** Currency code. */
  currency?: string;
  /** Payment method used. */
  method?: PaymentMethod;
  /** Timestamp of the event (ISO 8601). */
  timestamp: string;
  /** Additional event-specific data. */
  data?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Internal / shared
// ---------------------------------------------------------------------------

/**
 * Shape of every API response envelope returned by the gateway.
 */
export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
}

/**
 * HTTP method used for API calls (internal).
 */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

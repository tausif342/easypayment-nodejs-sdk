/**
 * @fileoverview Unit tests for the Easy Payment Node.js SDK.
 *
 * Uses Jest with ts-jest to test client methods, validation, error handling,
 * and webhook signature verification.
 */

import { EasyPaymentClient } from '../src/client.js';
import { ValidationError, ApiError, EasyPaymentError, WebhookError } from '../src/errors.js';
import { validatePaymentRequest, validateTrxId, verifyWebhookSignature, isValidPaymentMethod } from '../src/utils.js';
import type { PaymentRequest } from '../src/types.js';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

// Mock global fetch so we don't make real HTTP requests
const mockFetch = jest.fn();
global.fetch = mockFetch;

/** Helper to create a successful JSON response. */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ---------------------------------------------------------------------------
// Client Construction
// ---------------------------------------------------------------------------

describe('EasyPaymentClient', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  describe('constructor', () => {
    it('should create a client with positional arguments', () => {
      const client = new EasyPaymentClient('merchant_123', 'sk_test_xxx');
      expect(client).toBeInstanceOf(EasyPaymentClient);
    });

    it('should create a client with a config object', () => {
      const client = new EasyPaymentClient({
        merchantId: 'merchant_123',
        apiKey: 'sk_test_xxx',
        baseUrl: 'https://sandbox.api.easypayment.io',
        timeout: 10_000,
      });
      expect(client).toBeInstanceOf(EasyPaymentClient);
    });

    it('should throw ValidationError when merchantId is missing', () => {
      expect(() => new EasyPaymentClient('', 'sk_test_xxx')).toThrow(ValidationError);
    });

    it('should throw ValidationError when apiKey is missing', () => {
      expect(() => new EasyPaymentClient('merchant_123', '')).toThrow(ValidationError);
    });
  });

  // -------------------------------------------------------------------------
  // createPayment
  // -------------------------------------------------------------------------

  describe('createPayment', () => {
    const client = new EasyPaymentClient('merchant_123', 'sk_test_xxx', 'https://sandbox.api.easypayment.io');
    const validPayment: PaymentRequest = {
      slug: 'ORDER-001',
      amount: 5000,
      method: 'card',
      customerName: 'Jane Doe',
      customerEmail: 'jane@example.com',
      customerPhone: '+2348000000000',
    };

    it('should create a payment successfully', async () => {
      mockFetch.mockResolvedValueOnce(
        jsonResponse({
          success: true,
          message: 'Payment created',
          trxId: 'TRX-abc123',
          slug: 'ORDER-001',
          paymentUrl: 'https://checkout.easypayment.io/TRX-abc123',
          status: 'pending',
        }),
      );

      const result = await client.createPayment(validPayment);
      expect(result.success).toBe(true);
      expect(result.trxId).toBe('TRX-abc123');
      expect(result.status).toBe('pending');
    });

    it('should throw ValidationError for invalid email', async () => {
      await expect(
        client.createPayment({ ...validPayment, customerEmail: 'not-an-email' }),
      ).rejects.toThrow(ValidationError);
    });

    it('should throw ValidationError for missing slug', async () => {
      await expect(
        client.createPayment({ ...validPayment, slug: '' }),
      ).rejects.toThrow(ValidationError);
    });

    it('should throw ValidationError for negative amount', async () => {
      await expect(
        client.createPayment({ ...validPayment, amount: -100 }),
      ).rejects.toThrow(ValidationError);
    });

    it('should throw ValidationError for invalid payment method', async () => {
      await expect(
        client.createPayment({ ...validPayment, method: 'carrier_pigeon' as never }),
      ).rejects.toThrow(ValidationError);
    });

    it('should throw ApiError on non-2xx response', async () => {
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ success: false, message: 'Unauthorized' }, 401),
      );

      await expect(client.createPayment(validPayment)).rejects.toThrow(ApiError);
      await expect(client.createPayment(validPayment)).rejects.toHaveProperty('statusCode', 401);
    });
  });

  // -------------------------------------------------------------------------
  // verifyPayment
  // -------------------------------------------------------------------------

  describe('verifyPayment', () => {
    const client = new EasyPaymentClient('merchant_123', 'sk_test_xxx', 'https://sandbox.api.easypayment.io');

    it('should verify a payment successfully', async () => {
      mockFetch.mockResolvedValueOnce(
        jsonResponse({
          success: true,
          message: 'Payment found',
          trxId: 'TRX-abc123',
          slug: 'ORDER-001',
          status: 'success',
          amount: 5000,
          currency: 'NGN',
        }),
      );

      const result = await client.verifyPayment('TRX-abc123');
      expect(result.success).toBe(true);
      expect(result.status).toBe('success');
      expect(result.amount).toBe(5000);
    });

    it('should throw ValidationError for empty trxId', async () => {
      await expect(client.verifyPayment('')).rejects.toThrow(ValidationError);
    });
  });

  // -------------------------------------------------------------------------
  // refundPayment
  // -------------------------------------------------------------------------

  describe('refundPayment', () => {
    const client = new EasyPaymentClient('merchant_123', 'sk_test_xxx', 'https://sandbox.api.easypayment.io');

    it('should process a full refund', async () => {
      mockFetch.mockResolvedValueOnce(
        jsonResponse({
          success: true,
          message: 'Refund initiated',
          trxId: 'TRX-abc123',
          refundId: 'REF-xyz789',
          status: 'refunded',
        }),
      );

      const result = await client.refundPayment({ trxId: 'TRX-abc123' });
      expect(result.success).toBe(true);
      expect(result.refundId).toBe('REF-xyz789');
    });

    it('should process a partial refund', async () => {
      mockFetch.mockResolvedValueOnce(
        jsonResponse({
          success: true,
          message: 'Partial refund initiated',
          trxId: 'TRX-abc123',
          refundId: 'REF-xyz790',
          status: 'partially_refunded',
        }),
      );

      const result = await client.refundPayment({
        trxId: 'TRX-abc123',
        amount: 2000,
        reason: 'Partial return',
      });
      expect(result.success).toBe(true);
      expect(result.status).toBe('partially_refunded');
    });

    it('should throw ValidationError for negative refund amount', async () => {
      await expect(
        client.refundPayment({ trxId: 'TRX-abc123', amount: -500 }),
      ).rejects.toThrow(ValidationError);
    });
  });

  // -------------------------------------------------------------------------
  // verifyWebhookSignature
  // -------------------------------------------------------------------------

  describe('verifyWebhookSignature', () => {
    const client = new EasyPaymentClient('merchant_123', 'sk_test_secret', 'https://sandbox.api.easypayment.io');
    const crypto = require('crypto');

    it('should verify a valid signature', () => {
      const payload = JSON.stringify({ event: 'payment.success', trxId: 'TRX-123' });
      const signature = crypto.createHmac('sha256', 'sk_test_secret').update(payload).digest('hex');

      expect(client.verifyWebhookSignature(payload, signature)).toBe(true);
    });

    it('should reject an invalid signature', () => {
      const payload = JSON.stringify({ event: 'payment.success', trxId: 'TRX-123' });

      expect(client.verifyWebhookSignature(payload, 'badsignature')).toBe(false);
    });

    it('should reject a tampered payload', () => {
      const payload = JSON.stringify({ event: 'payment.success', trxId: 'TRX-123' });
      const signature = crypto.createHmac('sha256', 'sk_test_secret').update(payload).digest('hex');

      const tampered = JSON.stringify({ event: 'payment.failed', trxId: 'TRX-123' });
      expect(client.verifyWebhookSignature(tampered, signature)).toBe(false);
    });
  });
});

// ---------------------------------------------------------------------------
// Validation Utilities
// ---------------------------------------------------------------------------

describe('validatePaymentRequest', () => {
  const validRequest: PaymentRequest = {
    slug: 'ORDER-001',
    amount: 5000,
    method: 'card',
    customerName: 'Jane Doe',
    customerEmail: 'jane@example.com',
    customerPhone: '+2348000000000',
  };

  it('should pass for a valid request', () => {
    expect(() => validatePaymentRequest(validRequest)).not.toThrow();
  });

  it('should throw for empty slug', () => {
    expect(() => validatePaymentRequest({ ...validRequest, slug: '' })).toThrow(ValidationError);
  });

  it('should throw for zero amount', () => {
    expect(() => validatePaymentRequest({ ...validRequest, amount: 0 })).toThrow(ValidationError);
  });

  it('should throw for invalid email', () => {
    expect(() => validatePaymentRequest({ ...validRequest, customerEmail: 'bad' })).toThrow(ValidationError);
  });

  it('should throw for empty phone', () => {
    expect(() => validatePaymentRequest({ ...validRequest, customerPhone: '' })).toThrow(ValidationError);
  });
});

describe('validateTrxId', () => {
  it('should pass for a valid trxId', () => {
    expect(() => validateTrxId('TRX-abc123')).not.toThrow();
  });

  it('should throw for empty trxId', () => {
    expect(() => validateTrxId('')).toThrow(ValidationError);
  });
});

describe('isValidPaymentMethod', () => {
  it('should return true for valid methods', () => {
    expect(isValidPaymentMethod('card')).toBe(true);
    expect(isValidPaymentMethod('bank_transfer')).toBe(true);
    expect(isValidPaymentMethod('mobile_money')).toBe(true);
    expect(isValidPaymentMethod('ussd')).toBe(true);
    expect(isValidPaymentMethod('crypto')).toBe(true);
  });

  it('should return false for invalid methods', () => {
    expect(isValidPaymentMethod('cash')).toBe(false);
    expect(isValidPaymentMethod('cheque')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Error Classes
// ---------------------------------------------------------------------------

describe('Error classes', () => {
  it('EasyPaymentError should have correct name and code', () => {
    const err = new EasyPaymentError('test', 'TEST_CODE');
    expect(err.name).toBe('EasyPaymentError');
    expect(err.code).toBe('TEST_CODE');
    expect(err.message).toBe('test');
  });

  it('ValidationError should include field', () => {
    const err = new ValidationError('bad input', 'amount');
    expect(err).toBeInstanceOf(EasyPaymentError);
    expect(err.field).toBe('amount');
  });

  it('ApiError should include statusCode and responseBody', () => {
    const err = new ApiError('server error', 500, { detail: 'boom' });
    expect(err).toBeInstanceOf(EasyPaymentError);
    expect(err.statusCode).toBe(500);
    expect(err.responseBody).toEqual({ detail: 'boom' });
  });

  it('WebhookError should be instanceof EasyPaymentError', () => {
    const err = new WebhookError('bad signature');
    expect(err).toBeInstanceOf(EasyPaymentError);
    expect(err.name).toBe('WebhookError');
  });
});

// ---------------------------------------------------------------------------
// Webhook Signature Utility
// ---------------------------------------------------------------------------

describe('verifyWebhookSignature (standalone)', () => {
  const crypto = require('crypto');
  const secret = 'sk_test_secret';

  it('should verify a correct signature', () => {
    const payload = '{"event":"payment.success"}';
    const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    expect(verifyWebhookSignature(payload, sig, secret)).toBe(true);
  });

  it('should reject a wrong signature', () => {
    expect(verifyWebhookSignature('payload', 'wrong', secret)).toBe(false);
  });

  it('should throw if payload is missing', () => {
    expect(() => verifyWebhookSignature('', 'sig', secret)).toThrow();
  });
});

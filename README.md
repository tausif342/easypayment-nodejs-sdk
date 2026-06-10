# @easypayment/nodejs-sdk

Official Node.js SDK for the **Easy Payment Gateway**. Create payments, verify transaction status, request refunds, and validate webhook signatures — all with full TypeScript support.

---

## Installation

```bash
npm install @easypayment/nodejs-sdk
# or
yarn add @easypayment/nodejs-sdk
# or
pnpm add @easypayment/nodejs-sdk
```

## Requirements

- **Node.js** ≥ 16.0.0
- TypeScript 5.x (optional — the SDK ships with built-in type declarations)

---

## Quick Start

```ts
import { EasyPaymentClient } from '@easypayment/nodejs-sdk';

// Initialize the client
const client = new EasyPaymentClient('your_merchant_id', 'sk_live_your_api_key');

// Create a payment
const payment = await client.createPayment({
  slug: 'ORDER-001',
  amount: 5000, // 50.00 in smallest currency unit (e.g. cents/kobo)
  method: 'card',
  customerName: 'Jane Doe',
  customerEmail: 'jane@example.com',
  customerPhone: '+2348000000000',
});

console.log('Transaction ID:', payment.trxId);
console.log('Payment URL:', payment.paymentUrl);
```

---

## Configuration

### Constructor (positional arguments)

```ts
const client = new EasyPaymentClient(merchantId, apiKey, baseUrl?);
```

| Parameter      | Type   | Required | Default                              | Description                    |
|----------------|--------|----------|--------------------------------------|--------------------------------|
| `merchantId`   | string | ✅       | —                                    | Your merchant ID               |
| `apiKey`       | string | ✅       | —                                    | Your secret API key            |
| `baseUrl`      | string | ❌       | `https://api.easypayment.io`         | API base URL (use sandbox URL for testing) |

### Constructor (config object)

```ts
const client = new EasyPaymentClient({
  merchantId: 'your_merchant_id',
  apiKey: 'sk_live_your_api_key',
  baseUrl: 'https://sandbox.api.easypayment.io',  // optional
  timeout: 60_000,                                 // optional, default 30s
  maxRetries: 2,                                   // optional, default 0
  defaultHeaders: {                                // optional
    'X-Custom-Header': 'value',
  },
});
```

---

## API Reference

### `createPayment(data)`

Initiates a new payment.

**Endpoint:** `POST /api/pay/create`

```ts
const payment = await client.createPayment({
  slug: 'ORDER-001',           // Unique reference for this payment
  amount: 5000,                // Amount in smallest currency unit
  method: 'card',              // Payment method
  customerName: 'Jane Doe',
  customerEmail: 'jane@example.com',
  customerPhone: '+2348000000000',
  metadata: { cartId: 'CART-999' },  // Optional
});
```

**Parameters:**

| Field            | Type     | Required | Description                                    |
|------------------|----------|----------|------------------------------------------------|
| `slug`           | string   | ✅       | Unique payment reference                       |
| `amount`         | number   | ✅       | Amount in smallest currency unit (must be > 0) |
| `method`         | string   | ✅       | One of: `card`, `bank_transfer`, `mobile_money`, `ussd`, `crypto` |
| `customerName`   | string   | ✅       | Customer's full name                           |
| `customerEmail`  | string   | ✅       | Valid email address                            |
| `customerPhone`  | string   | ✅       | Phone number                                   |
| `metadata`       | object   | ❌       | Custom key-value metadata                      |

**Returns:** `PaymentResponse`

```ts
interface PaymentResponse {
  success: boolean;
  message: string;
  trxId: string;          // Gateway transaction ID
  slug: string;
  paymentUrl?: string;    // Redirect URL for checkout
  status: PaymentStatus;
}
```

---

### `verifyPayment(trxId)`

Verifies the current status of a payment.

**Endpoint:** `GET /api/pay/verify/{trxId}`

```ts
const result = await client.verifyPayment('TRX-abc123');

if (result.status === 'success') {
  // Payment confirmed — fulfill the order
  fulfillOrder(result.slug);
}
```

**Returns:** `VerificationResponse`

```ts
interface VerificationResponse {
  success: boolean;
  message: string;
  trxId: string;
  slug: string;
  status: PaymentStatus;
  amount: number;
  currency?: string;
  method?: PaymentMethod;
  createdAt?: string;
  updatedAt?: string;
}
```

---

### `refundPayment(data)`

Requests a refund for an existing payment.

**Endpoint:** `POST /api/pay/refund`

```ts
// Full refund
const refund = await client.refundPayment({
  trxId: 'TRX-abc123',
});

// Partial refund
const partial = await client.refundPayment({
  trxId: 'TRX-abc123',
  amount: 2000,
  reason: 'Customer returned item',
});
```

**Parameters:**

| Field     | Type   | Required | Description                          |
|-----------|--------|----------|--------------------------------------|
| `trxId`   | string | ✅       | Transaction ID to refund             |
| `amount`  | number | ❌       | Partial refund amount (defaults to full) |
| `reason`  | string | ❌       | Reason for the refund                |

**Returns:** `RefundResponse`

```ts
interface RefundResponse {
  success: boolean;
  message: string;
  trxId: string;
  refundId: string;
  status: PaymentStatus;
}
```

---

### `verifyWebhookSignature(payload, signature)`

Verifies that a webhook was sent by Easy Payment and hasn't been tampered with.

```ts
const isValid = client.verifyWebhookSignature(rawBody, signatureHeader);
if (!isValid) {
  throw new Error('Invalid webhook signature');
}
```

> ⚠️ **Important:** Always verify webhook signatures before processing the payload. Pass the **raw** request body string, not a parsed object.

---

## Webhook Handling

Easy Payment sends webhook events to your server for payment status changes. Here's how to handle them securely:

### Express.js Example

```ts
import express from 'express';
import { EasyPaymentClient, type WebhookPayload } from '@easypayment/nodejs-sdk';

const app = express();
const client = new EasyPaymentClient('merchant_id', 'sk_live_key');

// MUST use raw body parser for signature verification
app.post(
  '/webhooks/easypayment',
  express.raw({ type: 'application/json' }),
  (req, res) => {
    const rawBody = req.body.toString('utf8');
    const signature = req.headers['x-easypay-signature'] as string;

    // 1. Verify the signature
    if (!client.verifyWebhookSignature(rawBody, signature)) {
      return res.status(401).json({ error: 'Invalid signature' });
    }

    // 2. Parse the verified payload
    const event: WebhookPayload = JSON.parse(rawBody);

    // 3. Handle the event
    switch (event.event) {
      case 'payment.success':
        console.log(`Payment ${event.trxId} succeeded!`);
        fulfillOrder(event.slug);
        break;

      case 'payment.failed':
        console.log(`Payment ${event.trxId} failed.`);
        notifyCustomer(event.slug);
        break;

      case 'refund.success':
        console.log(`Refund for ${event.trxId} processed.`);
        updateRefundStatus(event.trxId);
        break;

      default:
        console.log(`Unhandled event: ${event.event}`);
    }

    // 4. Acknowledge receipt
    res.json({ received: true });
  },
);
```

### Next.js App Router Example

```ts
// app/api/webhooks/easypayment/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { EasyPaymentClient, type WebhookPayload } from '@easypayment/nodejs-sdk';

const client = new EasyPaymentClient(
  process.env.EASYPAY_MERCHANT_ID!,
  process.env.EASYPAY_API_KEY!,
);

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get('x-easypay-signature') ?? '';

  if (!client.verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  const event: WebhookPayload = JSON.parse(rawBody);

  // Process the event
  console.log(`Webhook received: ${event.event} for ${event.trxId}`);

  return NextResponse.json({ received: true });
}
```

---

## Error Handling

The SDK provides a hierarchy of error classes so you can handle different failure modes:

```ts
import {
  EasyPaymentError,
  ValidationError,
  ApiError,
  WebhookError,
} from '@easypayment/nodejs-sdk';

try {
  const payment = await client.createPayment({ /* ... */ });
} catch (error) {
  if (error instanceof ValidationError) {
    // Invalid input — check error.field
    console.error(`Validation failed on field: ${error.field}`);
    console.error(error.message);
  } else if (error instanceof ApiError) {
    // Gateway returned an error — check error.statusCode
    console.error(`API error ${error.statusCode}: ${error.message}`);
    console.error('Response body:', error.responseBody);
  } else if (error instanceof EasyPaymentError) {
    // Generic SDK error
    console.error(`SDK error [${error.code}]: ${error.message}`);
  } else {
    // Unexpected error
    throw error;
  }
}
```

### Error Classes

| Class               | Code               | When                                            |
|---------------------|--------------------|--------------------------------------------------|
| `EasyPaymentError`  | varies             | Base class for all SDK errors                    |
| `ValidationError`   | `VALIDATION_ERROR` | Invalid or missing request parameters            |
| `ApiError`          | `API_ERROR`        | Gateway responded with non-2xx status            |
| `WebhookError`      | `WEBHOOK_ERROR`    | Webhook processing / signature errors            |

---

## TypeScript Support

The SDK is written in TypeScript and ships with full type declarations. No `@types` package needed.

```ts
import {
  type PaymentRequest,
  type PaymentResponse,
  type VerificationResponse,
  type RefundResponse,
  type WebhookPayload,
  type PaymentMethod,
  type PaymentStatus,
  type ClientConfig,
} from '@easypayment/nodejs-sdk';
```

### Payment Status Values

```ts
type PaymentStatus =
  | 'pending'
  | 'processing'
  | 'success'
  | 'failed'
  | 'refunded'
  | 'partially_refunded'
  | 'cancelled';
```

### Payment Methods

```ts
type PaymentMethod = 'card' | 'bank_transfer' | 'mobile_money' | 'ussd' | 'crypto';
```

---

## Utility Functions

The SDK also exports standalone utility functions:

```ts
import {
  verifyWebhookSignature,
  validatePaymentRequest,
  validateTrxId,
  isValidPaymentMethod,
} from '@easypayment/nodejs-sdk';

// Validate before calling the API
validatePaymentRequest(paymentData); // throws ValidationError if invalid

// Check a payment method string
isValidPaymentMethod('card'); // true
isValidPaymentMethod('cash'); // false

// Standalone webhook verification
const isAuthentic = verifyWebhookSignature(rawBody, sigHeader, apiKey);
```

---

## Testing

Run the test suite:

```bash
npm test
```

Run with coverage:

```bash
npm run test:coverage
```

---

## Sandbox / Test Mode

To test your integration without processing real payments, use the sandbox base URL:

```ts
const client = new EasyPaymentClient(
  'merchant_test_id',
  'sk_test_your_test_key',
  'https://sandbox.api.easypayment.io',
);
```

---

## Security Best Practices

1. **Never expose your API key** in client-side code or version control. Use environment variables.
2. **Always verify webhook signatures** before processing webhook payloads.
3. **Use the raw request body** for signature verification — parsing JSON first can change whitespace and invalidate the signature.
4. **Return a 200 response quickly** for webhooks and process the event asynchronously to avoid timeouts.
5. **Idempotency** — Design your webhook handler to handle duplicate deliveries gracefully.

---

## License

MIT © Easy Payment

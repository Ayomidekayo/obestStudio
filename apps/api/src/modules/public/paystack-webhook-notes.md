Paystack webhook notes
======================

The controller supports both webhook signature formats documented by Paystack:

- `Paystack-Signature` using `PAYSTACK_WEBHOOK_SECRET` and a timestamped v1 HMAC.
- Legacy `x-paystack-signature` using `PAYSTACK_SECRET_KEY`.

The Express JSON parser must preserve the exact raw body for `/payments/paystack/webhook`.

Local callback verification works through the browser redirect. Paystack server-to-server webhooks require a publicly reachable HTTPS endpoint (for example a deployed staging environment or a secure development tunnel); Paystack cannot call a private localhost address.

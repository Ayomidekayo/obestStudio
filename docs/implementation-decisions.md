# Obest Photo Studio — Implementation Decisions

## Confirmed architecture

- Public website is served by Vite at `/`.
- Staff pages are served by the same React application using dedicated routes.
- Frontend: React + TypeScript + Vite + Tailwind CSS v4. Use Tailwind utility classes in the component markup; do not create one stylesheet per page or component.
- API: Node.js + Express + TypeScript. Do not use NestJS or Next.js for this project.
- Database: PostgreSQL + Prisma ORM 7 with the PostgreSQL driver adapter.
- API prefix: `/api/v1`.
- Vite port: `51734`.
- Express port: `6001`. Avoid port `6000` because Chromium blocks it as an unsafe port.
- Public visitors can enquire/book without creating a client login. Client authentication is optional and will be added separately.
- Staff accounts self-register with email/password but remain pending until the owner assigns role(s).
- The first owner is created through a protected one-time bootstrap action; no owner password is hardcoded.
- Effective permissions are enforced in the API, not just hidden in the frontend.
- Cloudinary API secrets remain in the API environment. The backend signs only server-approved upload parameters.
- WhatsApp contact uses a configured secretary number, never a fabricated business number.

## Payments

A guest booking request records a payment preference. The backend calculates the amount due from database prices and validated discounts. A booking remains `UNPAID` until a payment transaction is verified. The current milestone does not charge a card or create a Paystack checkout.

Payment plans:

- `PAY_IN_FULL_NOW`: full discounted booking total is intended to be paid at checkout.
- `PAY_DEPOSIT_NOW`: configured package deposit percentage is intended to be paid at checkout; the rest remains outstanding.
- `PAY_LATER`: amount due now is zero; staff follows up under the booking's payment terms.

## Owner-controlled public announcement

- The announcement and its active date range live in `SeasonalAnnouncement`.
- Only staff with `announcements.manage` can toggle its homepage visibility.
- The celebration accent has an independent on/off flag.
- Public responses include only active, homepage-visible announcements inside their date range.

# Obest Photo Studio — Full-stack foundation

This is the unified starting project for Obest Photo Studio. It brings the public website and staff workspace into one React application, backed by one Express API and one PostgreSQL database.

## Technology decisions

- **Frontend:** React 19 + TypeScript + Vite 8
- **Styling:** Tailwind CSS v4. Page and component styling lives in `className` utility classes. `src/index.css` contains only Tailwind's required import; there are no separate page stylesheets.
- **Backend:** Node.js + Express 5 + TypeScript (ES modules)
- **Validation:** Zod
- **Database:** PostgreSQL + Prisma ORM 7 using the PostgreSQL driver adapter
- **Authentication:** bcrypt password hashes, short-lived signed access cookies, rotated opaque refresh sessions, HTTP-only cookies, server-side role/permission checks
- **Media:** Cloudinary signed direct uploads. The API secret stays on the server.
- **Public contact:** WhatsApp deep link configured with the secretary's number in the frontend environment.

This project intentionally uses **Express, not NestJS**, and **Vite/React, not Next.js**.

## Required ports

| Service | Address |
|---|---|
| Website | `http://localhost:51734` |
| Express API | `http://localhost:6001` |
| API prefix | `/api/v1` |
| API health | `http://localhost:6001/api/v1/health` |
| Public homepage data | `http://localhost:6001/api/v1/public/homepage` |

Port `6000` is deliberately not used because Chromium-based browsers reserve it as an unsafe port. The frontend is strict-pinned to `51734`, and the API is strict-pinned to `6001`.

## Project layout

```text
obest-photo-studio/
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   └── seed.ts
│   │   ├── src/
│   │   │   ├── common/
│   │   │   ├── config/
│   │   │   ├── database/
│   │   │   ├── health/
│   │   │   └── modules/
│   │   │       ├── auth/
│   │   │       ├── media/
│   │   │       ├── public/
│   │   │       └── site-settings/
│   │   └── prisma.config.ts
│   └── web/
│       ├── public/obest-logo.webp
│       └── src/
│           ├── components/
│           ├── lib/
│           ├── pages/
│           └── main.tsx
├── docs/
└── package.json
```

Each API module separates routes, controller, service, repository, schema and types where appropriate:

- **Routes:** middleware and endpoint definitions.
- **Controllers:** request/response handling and validation calls.
- **Services:** business rules and orchestration.
- **Repositories:** Prisma queries and transactions.
- **Schemas:** Zod validation of untrusted request data.
- **Types:** shared TypeScript contracts.

The frontend uses feature/page components and a shared API client. Cookies are included on API requests; the API refreshes an expired access session through the refresh endpoint.

## First-time setup on Windows PowerShell

### 1. Check Node.js

Use Node.js **22.18 or newer** (Node 24 LTS is also suitable):

```powershell
node -v
npm -v
```

### 2. Extract the project and create environment files

Run all commands from the folder containing the root `package.json`:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env
```

### 3. Create the PostgreSQL database

Create an empty database named:

```text
obest_photo_studio
```

Edit `apps/api/.env` and replace the example `DATABASE_URL` with your PostgreSQL connection string. For a local PostgreSQL installation, it will look like:

```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/obest_photo_studio?schema=public"
```

Percent-encode special characters in the database password. For example, `@` becomes `%40`, `$` becomes `%24`, and `#` becomes `%23`. Hosted providers may require an SSL parameter such as `?sslmode=require`; keep the SSL option from the provider's connection string.

Prisma 7 reads the connection URL from `apps/api/prisma.config.ts`. The runtime PostgreSQL adapter reads the same `DATABASE_URL` after the API loads `.env`.

### 4. Generate the authentication secrets

Generate two different values in PowerShell. Run the command twice and copy each output into `apps/api/.env`:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Use one value for `JWT_ACCESS_SECRET` and the other for `OWNER_SETUP_SECRET`. Do not reuse one value for both. Do not put either secret in the frontend environment file or commit `.env` files to Git.

Make sure the API environment includes:

```env
API_PORT=6001
API_PREFIX=api/v1
WEB_ORIGIN=http://localhost:51734
JWT_ACCESS_SECRET=PASTE_FIRST_RANDOM_VALUE_HERE
OWNER_SETUP_SECRET=PASTE_DIFFERENT_RANDOM_VALUE_HERE
ACCESS_TOKEN_TTL_SECONDS=900
REFRESH_TOKEN_TTL_DAYS=14
BCRYPT_ROUNDS=12
```

Cloudinary credentials are optional until you begin staff media uploads. Keep them in `apps/api/.env` only:

```env
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

### 5. Configure the secretary's WhatsApp number

Edit `apps/web/.env`:

```env
VITE_API_BASE_URL=http://localhost:6001/api/v1
VITE_WHATSAPP_NUMBER=2348012345678
```

Replace the example number with the secretary's real WhatsApp number in international format, without `+`, spaces or hyphens. The WhatsApp button is displayed on the public website. Until this variable is set to a valid number, its click explains how to configure it instead of opening an incorrect recipient.

### 6. Install dependencies, generate Prisma Client, migrate and seed

Run in this order from the project root:

```powershell
npm install
npm run db:generate
npm run db:migrate --workspace @studio/api -- --name init
npm run db:seed
```

Do not run the seed if migration failed. Fix the first Prisma error before continuing. If you see `P1013`, inspect `DATABASE_URL` for the scheme, port, database name and password encoding. If the database password contains reserved URL characters, percent-encode them.

The seed creates permission records, predefined roles, demo studio packages, a demo coupon and a sample seasonal homepage announcement. It does **not** create a hardcoded owner or staff password.

### 7. Start the website and API

```powershell
npm run dev
```

Open:

- Public website: `http://localhost:51734`
- API health: `http://localhost:6001/api/v1/health`

You can also start the API and website in separate terminals:

```powershell
npm run dev:api
```

```powershell
npm run dev:web
```

## Owner-first registration and login flow

### Create the first owner

1. Ensure migration and seed have completed successfully.
2. Open `http://localhost:51734/owner/setup`.
3. Enter the real owner's first name, last name, email and strong password.
4. Enter the private value configured as `OWNER_SETUP_SECRET` in `apps/api/.env`.
5. Submit once. The backend checks under a PostgreSQL transaction that an owner does not already exist, creates the owner, assigns the `OWNER` role and writes an audit record.
6. The one-time setup endpoint refuses another owner bootstrap after an owner exists.
7. Sign in at `http://localhost:51734/staff/sign-in` using the owner email and password.

The owner setup route is protected by a secret header and a rate limit. Do not publish or share the setup secret. Remove it from the environment after the first owner is created, then restart the API. The normal owner login does not need this setup secret.

### Register staff

1. Open `http://localhost:51734/staff/sign-in` and follow **Create a staff account**, or go directly to `http://localhost:51734/staff/register`.
2. The staff member submits their name, email, optional phone number and password.
3. The backend creates the account as `PENDING_APPROVAL` with no role and no operational permissions.
4. The staff member can sign in and see only the pending-approval screen.
5. The owner opens **Review staff registrations** from the dashboard at `/staff/approvals`.
6. The owner assigns one or more roles. The backend activates the account and writes an audit record.
7. The staff member signs in again and is routed to the staff workspace.

The seeded roles include `ADMIN`, `SECRETARY`, `CAMERAMAN`, `PHOTO_EDITOR`, `PODCAST_EDITOR` and `STAFF`. Staff registration cannot select a role. The normal role-assignment endpoint excludes `OWNER` and `CLIENT`; granting another owner is deliberately not part of ordinary staff approval. Only the owner has the role-assignment permission in the starter permission policy.

The owner currently assigns predefined roles. A role/permission editor that lets the owner create custom roles and tune each permission will be implemented as the next user-management milestone.

## Current API endpoints

### Public

- `GET /api/v1/health`
- `GET /api/v1/public/homepage`
- `POST /api/v1/public/bookings` — guest booking-request endpoint; it calculates package and coupon totals on the server and does not charge a payment method yet.

### Owner bootstrap and staff authentication

- `GET /api/v1/auth/owner/status`
- `POST /api/v1/auth/owner/bootstrap`
- `POST /api/v1/auth/staff/register`
- `POST /api/v1/auth/staff/login`
- `POST /api/v1/auth/staff/refresh`
- `POST /api/v1/auth/staff/logout`
- `GET /api/v1/auth/staff/me`
- `GET /api/v1/auth/staff/pending` — permission protected
- `GET /api/v1/auth/staff/roles` — permission protected
- `PATCH /api/v1/auth/staff/:userId/roles` — permission protected

### Website settings and media foundation

- `GET /api/v1/site-settings/homepage-announcement` — requires `announcements.manage`
- `PATCH /api/v1/site-settings/homepage-announcement/:announcementId` — requires `announcements.manage`
- `POST /api/v1/media/cloudinary/signature` — requires the permission for the requested asset category

## Cloudinary integration

The Cloudinary endpoint generates a signed upload using server-owned folder values based on the asset category. The browser receives the Cloudinary cloud name, API key, timestamp, folder and signature, then uploads the file directly to Cloudinary. The Cloudinary API secret never reaches the browser. The API does not sign arbitrary parameters supplied by a client.

After creating or opening your Cloudinary account, copy the cloud name, API key and API secret from the Cloudinary Console into `apps/api/.env`, then restart the API. The frontend helper is available at `apps/web/src/lib/media.api.ts` as `uploadStudioImage(file, assetType)`.

Upload categories currently map to these server-defined folders:

- `PROFILE` → `obest-photo-studio/staff/profile`
- `PORTFOLIO` → `obest-photo-studio/website/portfolio`
- `RAW_PHOTO` → `obest-photo-studio/sessions/raw` (authenticated delivery)
- `EDITED_PHOTO` → `obest-photo-studio/sessions/edited` (authenticated delivery)

The helper accepts JPG, PNG and WEBP files up to 20 MB. The route requires an authenticated staff session and a permission appropriate to the requested asset type. Raw and edited images use Cloudinary authenticated delivery; profile and portfolio images use public delivery. Booking/session-specific authorization, signed download delivery, upload metadata records and a full media library screen will be added with the photography workflow. The current media helper is for images; podcast audio/video uploads are a later feature.

## Homepage announcement switch

The public homepage displays an active, date-valid announcement if one exists in the database. A staff member with `announcements.manage` sees the on/off switch in the staff dashboard. Turning it off updates both `isActive` and `showOnHomepage`; visitors can no longer see the message. The celebration accent has its own switch. Only staff with the permission can change these settings.

## Security rules in this foundation

- Passwords are stored as bcrypt hashes, never as plain text.
- Access and refresh tokens are stored in HTTP-only cookies; refresh token values are stored in the database as SHA-256 hashes.
- Refresh tokens rotate and are revoked when used.
- Protected routes check the account and permission in the database, not only in the UI.
- Pending accounts cannot call operational endpoints requiring permissions.
- Registration, login and owner bootstrap have request rate limits.
- Owner bootstrap is one-time and transaction protected.
- Normal staff approval cannot grant the `OWNER` role.
- Cloudinary API secret remains on the API server.
- Do not expose Paystack secrets, original photo URLs or customer gallery links in public responses.

## What is included now versus later

**Included in this foundation:** public responsive homepage, staff sign-in and registration, first-owner bootstrap, pending approval, predefined role assignment, permission-protected staff pages, HTTP-only sessions, API client, announcement switch, WhatsApp click-to-chat link, PostgreSQL/Prisma foundation and Cloudinary signed image-upload helper.

**Next implementation slices:** custom role and permission management; owner user-management screen for existing staff changes and suspension; customer enquiry/booking UI; full service/package website editor; internal staff chat; Cloudinary media library; photo session and proofing workflow; editing/podcast assignments and reviews; payments and Paystack webhooks; notifications and reporting.

This is a runnable foundation, not a claim that the complete photography operations platform is already implemented. Keep implementing feature-by-feature against the existing structure.

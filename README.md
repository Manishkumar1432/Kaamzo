# Kaamzo home services

Kaamzo has separate Expo apps for customers/providers and administrators. Customers request work, admins coordinate and assign verified providers, and providers see only the job details needed to complete assigned work. Customer/provider contact details are not exposed across roles.

## Requirements

- Node.js 20+
- npm 10+
- MongoDB (local or Atlas)
- Expo Go for local device testing, or an Android development build

## Configure and run

1. Copy `backend/.env.example` to `backend/.env`. Set `MONGO_URI` and a long random `JWT_SECRET`. `JWT_EXPIRES_IN` defaults to 30 days. Do not commit `.env`. Rotate any database credentials that have been shared in chat, logs, or source control.
2. For photo storage, configure Cloudinary and a **signed** upload preset restricted to image formats and a 5 MB maximum, then set the four Cloudinary variables. Without them, the API reports image uploads unavailable rather than silently accepting a broken upload.
3. Configure `SMTP_URL`, `MAIL_FROM`, and `APP_RESET_URL` to enable password reset emails. The reset deep link opens the mobile password reset form.
4. Install from the repository root with `npm install`.
5. In one terminal run `npm run dev:api`.
6. The mobile app defaults to the deployed API at `https://kaamzo-9p7v.onrender.com/api`. To override it, copy `frontend/.env.example` to `frontend/.env` and set `EXPO_PUBLIC_API_URL`. For local-device testing, use your computer's reachable LAN address (not `localhost`). Run `npm run dev:mobile`.
7. Run the separate admin app with `npm run dev:admin`. To override its API URL, copy `Admin/.env.example` to `Admin/.env` and set `EXPO_PUBLIC_API_URL`.
8. Create the first admin via `ADMIN_EMAIL` / `ADMIN_PASSWORD` in the backend environment, then `npm run seed:admin -w backend`. Public registration permits customer/provider roles only; administrator accounts can sign in only in the Admin app.

For production deployments, run `npm run build:api` from the repository root before starting or restarting the API with `npm run start:api`. The server runs the compiled `backend/dist` output, so deploying source changes without rebuilding can leave new routes unavailable.

The API listens on port 4000 by default. `GET /api/health` is a database-aware health check. The first call to `GET /api/categories` creates the standard service categories if the collection is empty.

## Android build

Install EAS CLI (`npm install --global eas-cli`), run `eas login`, then from `frontend` run `eas build:configure` and `eas build --platform android --profile preview`. For local device testing, `npx expo run:android` requires Android Studio and an Android SDK.

The Admin app has its own Expo configuration and Android package ID. Build it separately from `Admin` after configuring EAS for that app.

## Current API surface

- `/api/auth`: register, login, forgot-password request, profile, logout
- `/api/categories`: list active service categories
- `/api/bookings`: customer create/list/detail/cancel; provider assigned jobs and status updates
- `/api/admin`: overview, date-filtered activity timeline, customer/provider lists, provider verification, request filters, assignment, status, contact-sharing authorization
- `/api/messages`: role-scoped admin-customer/admin-provider conversations
- `/api/notifications`: authenticated user's notifications
- `/api/payments`: customer's payment records; admin quote/reconciliation routes are under `/api/admin`
- `/api/uploads/signature`: short-lived Cloudinary upload signature

Payments are represented by a payment record model and admin listing/status APIs; a payment gateway is not wired up yet. Password reset requests use a short-lived hashed token and email delivery. Set a restrictive CORS origin and deploy behind HTTPS before production. Payments are modeled and can be managed by admins but no payment gateway is connected; integrate a provider and verify payment webhooks before accepting live payments.

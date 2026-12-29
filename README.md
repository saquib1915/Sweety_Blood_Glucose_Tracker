# Sweety — Blood Glucose Tracker

A full-stack glucose journal built with React, Express, PostgreSQL, Redis and BullMQ. Patients can securely record readings, explore daily and monthly trends, and schedule reminders. Doctors can view only patients explicitly assigned to their account.

## Features

- Patient registration and login with bcrypt password hashing and JWT authentication.
- Create, edit and delete glucose readings, with four time slots per day.
- Server-side readings pagination with Previous/Next controls.
- Daily, month-to-date and previous-month report summaries.
- Monthly daily-average line chart powered by Recharts.
- Redis-backed report and trend caching with invalidation after reading mutations.
- BullMQ daily reminder queue and background worker; email delivery through SMTP.
- Doctor workspace for assigned-patient lists and patient reading history.
- Docker Compose stack for PostgreSQL, Redis, the API/frontend and the worker.
- Server tests with Node's test runner and frontend component tests with React Testing Library/Vitest.

## Requirements

- Node.js 20.19+ (Node 22 recommended) and npm
- PostgreSQL 14+
- Redis 6+ / Valkey 8 for caching and reminders
- SMTP account to deliver reminder emails

## Install and configure

1. Create a PostgreSQL database named `sweety`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`, a long random `JWT_SECRET`, and `REDIS_URL`.
3. Install dependencies and initialize the schema:

   ```sh
   npm install
   npm run db:init
   npm run db:seed
   ```

4. Start the API and frontend:

   ```sh
   npm run dev
   ```

   Open <http://localhost:5173>. The API runs on <http://localhost:4000>.

5. Start the BullMQ worker in a second terminal:

   ```sh
   npm run worker
   ```

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `REMINDER_FROM` for email delivery. Without SMTP configuration, the worker logs a reminder due event but cannot send email.

The default demo login is `demo@sweety.local` / `SweetyDemo123!`. Change these using `DEMO_EMAIL` and `DEMO_PASSWORD` before seeding.

## Docker Compose

The Compose stack starts PostgreSQL, Redis, the app and a separate BullMQ worker:

```sh
docker compose up --build
```

Open <http://localhost:4000>. PostgreSQL and Redis data are stored in named volumes. Configure SMTP variables in `.env` to enable reminder email delivery. Stop with `docker compose down`; use `docker compose down -v` only when you intentionally want to delete local data.

## Tests and build

```sh
npm test
npm run build
```

Vitest runs the React Testing Library tests in jsdom and the server tests. The build creates the production frontend in `client/dist`.

## API overview

- `POST /api/auth/register`, `POST /api/auth/login`
- `GET /api/readings?page=1&limit=10` (maximum limit 100)
- `POST /api/readings`, `PUT /api/readings/:id`, `DELETE /api/readings/:id`
- `GET /api/reports?date=YYYY-MM-DD`
- `GET /api/readings/trend?month=YYYY-MM`
- `GET /api/doctor/patients`
- `GET /api/doctor/patients/:patientId/readings`
- `GET /api/reminders`, `PUT /api/reminders`

Authenticated routes use `Authorization: Bearer <token>`. Reading queries and mutations are scoped to the authenticated user's ID. Doctor endpoints require the doctor role and an explicit assignment in `doctor_patients`.

## Doctor account setup

Public registration always creates a patient account; users cannot self-select the doctor role. To create a doctor, promote a trusted account through a controlled database/admin process:

```sql
UPDATE users SET role = 'doctor' WHERE email = 'doctor@example.com';
INSERT INTO doctor_patients (doctor_id, patient_id)
SELECT d.id, p.id
FROM users d, users p
WHERE d.email = 'doctor@example.com'
  AND p.email = 'patient@example.com'
ON CONFLICT DO NOTHING;
```

The doctor then signs in normally and sees only assigned patients. Never expose role promotion or patient assignment to public users.

## Reminder behavior

A patient can enable a daily reminder, choose a local time and supply an IANA timezone such as `Asia/Kolkata`. The API stores the preference and schedules a timezone-aware BullMQ repeat job. The worker checks that the reminder is still enabled before sending. Configure SMTP credentials on both the API (not required) and worker (required); keep credentials in environment settings, never in source control.

## Render deployment

The repository code includes the Redis integration and worker, but the running Render environment must also be configured:

1. Create a Render Key Value instance (Redis-compatible Valkey) in the same region as the API. Use its **internal connection URL** as `REDIS_URL`. For a queue-backed service, choose a no-eviction policy if configurable.
2. Add `REDIS_URL` to the existing API Web Service environment. Keep the existing `DATABASE_URL`, `JWT_SECRET` and `CLIENT_URL`.
3. Create a separate Render **Background Worker** from this repository and branch. Use build command `npm install` and start command `npm run worker`. Set `DATABASE_URL`, `REDIS_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `REMINDER_FROM` on the worker.
4. Change the API and frontend build commands from `npm ci` to `npm install` so the expanded dependency set is resolved and the lockfile is refreshed. The frontend publish directory remains `client/dist`.
5. Deploy the API, worker and frontend. Confirm the API health endpoint and inspect worker logs after enabling a reminder.

Do not put database, Redis or SMTP credentials in GitHub. The worker cannot deliver email until valid SMTP settings are supplied. Adding a Redis instance and background worker may incur Render charges depending on the selected plans.

## Security notes

Passwords are bcrypt hashed, doctor access is assignment-scoped, and public registration cannot create doctor accounts. This is an educational tracker, not a medical device; glucose results should be interpreted with a qualified healthcare professional. Production hardening should include secure cookie-based sessions, rate limiting, account recovery, audit logging and stronger operational monitoring.

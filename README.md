# Sweety — Blood Glucose Tracker

A small full-stack glucose journal with a React and Vite frontend, Express API, and PostgreSQL storage. Users can create accounts, track up to four daily readings, edit or delete readings, and view daily, month-to-date, and previous-month reports.

## Requirements

- Node.js 18 or newer and npm
- PostgreSQL 14 or newer

## Install and configure

1. Create an empty PostgreSQL database named `sweety` (or choose a different name in `DATABASE_URL`).
2. Copy `.env.example` to `.env` and set the connection string and a long random `JWT_SECRET`.
3. Install packages and create the schema:

   ```sh
   npm install
   npm run db:init
   ```

4. Optionally add a demo account and today's sample readings:

   ```sh
   npm run db:seed
   ```

   The default demo login is `demo@sweety.local` / `SweetyDemo123!`. Change these via `DEMO_EMAIL` and `DEMO_PASSWORD` before seeding.

## Run with Docker Compose

The Compose stack starts PostgreSQL and the production app (React build + Express API):

```sh
docker compose up --build
```

Open <http://localhost:4000>. Data is stored in the named `sweety_pgdata` volume. Stop the stack with `docker compose down`; use `docker compose down -v` only when you intentionally want to delete the local database volume.

## Run locally

Start the API and frontend together:

```sh
npm run dev
```

Open <http://localhost:5173>. The API runs on <http://localhost:4000>. For a production frontend bundle, run `npm run build`; run the API with `npm start` after building.

## Tests

Run the server tests with:

```sh
npm test
```

## API overview

- `POST /api/auth/register`, `POST /api/auth/login`
- `GET /api/readings?page=1&limit=20` (defaults to 20; returns `total` and `totalPages`, with a maximum limit of 100)
- `POST /api/readings`, `PUT /api/readings/:id`, `DELETE /api/readings/:id`
- `GET /api/reports?date=YYYY-MM-DD`\n- `GET /api/readings/trend?month=YYYY-MM` (daily average, low, high and count for a month)\n- `GET /api/doctor/patients` and `GET /api/doctor/patients/:patientId/readings` (doctor role; assigned patients only)

Authenticated routes use `Authorization: Bearer <token>`. Reading queries and mutations are scoped to the authenticated user's ID. PostgreSQL enforces the one-slot-per-day rule as a final integrity check.

## Notes

- Doctor accounts use the `users.role` value `doctor`. New registrations remain patients by default; do not expose role selection in public registration. Assign a patient using an authenticated/admin-controlled database operation in `doctor_patients`; the doctor endpoints verify the assignment on every request.\n- The monthly trend endpoint returns one aggregate per day and is scoped to the signed-in user.\n- Docker Compose is intended for local development/demo use; change the sample database password and JWT secret before any shared deployment.\n- Reading dates are calendar dates. The browser supplies a `YYYY-MM-DD` value, and the API compares report ranges as calendar dates rather than converting them through timestamps.
- “Previous month” means the entire calendar month before the selected date's month. Empty report metrics are `null` and the UI shows a friendly empty state.
- Passwords are bcrypt hashed. Auth tokens are stored in local storage for this small demo; a production version should consider secure, httpOnly cookies, stronger account recovery, and rate limiting.
- Remaining assignment work: Redis-backed report caching with mutation invalidation, a BullMQ daily reminder worker, and React Testing Library form tests. These are not claimed as implemented in this branch. The trend API is available, but the chart UI still needs to be wired into the reports screen.

## Screenshots

![Sweety overview with demo readings](screenshots/overview.png)

![Daily and monthly reports](screenshots/reports.png)

## Deploy on Render

Create a Render Postgres database and keep it in the same region as the API service. For a temporary assignment demo, the free database is available for 30 days; choose a paid database if you need it to persist longer.

Create a **Web Service** for the API from the `main` branch, with the repository root as the root directory:

- Build command: `npm ci`
- Start command: `npm run db:init && npm run db:seed && npm start`
- Environment variables: `DATABASE_URL` (the database's internal URL), `JWT_SECRET` (generate a long random value), and `CLIENT_URL` (the frontend's Render URL)

Create a **Static Site** for the frontend, also from `main` and the repository root:

- Build command: `npm ci && npm run build`
- Publish directory: `client/dist`
- Environment variable: `VITE_API_URL` (the API Web Service URL)

After both services are created, set the API's `CLIENT_URL` to the Static Site URL and redeploy the API. Render assigns `PORT` automatically. Keep database credentials and `JWT_SECRET` in Render environment settings; never commit `.env`.

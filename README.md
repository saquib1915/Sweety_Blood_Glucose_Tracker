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

## Run

Start the API and frontend together:

```sh
npm run dev
```

Open <http://localhost:5173>. The API runs on <http://localhost:4000>. For a production frontend bundle, run `npm run build`; run the API with `npm start` after building.

## Tests

Run the reading input validation tests with:

```sh
npm test
```

## API overview

- `POST /api/auth/register`, `POST /api/auth/login`
- `GET /api/readings?page=1&limit=20`
- `POST /api/readings`, `PUT /api/readings/:id`, `DELETE /api/readings/:id`
- `GET /api/reports?date=YYYY-MM-DD`

Authenticated routes use `Authorization: Bearer <token>`. Reading queries and mutations are scoped to the authenticated user's ID. PostgreSQL enforces the one-slot-per-day rule as a final integrity check.

## Notes

- Reading dates are calendar dates. The browser supplies a `YYYY-MM-DD` value, and the API compares report ranges as calendar dates rather than converting them through timestamps.
- “Previous month” means the entire calendar month before the selected date's month. Empty report metrics are `null` and the UI shows a friendly empty state.
- Passwords are bcrypt hashed. Auth tokens are stored in local storage for this small demo; a production version should consider secure, httpOnly cookies, stronger account recovery, and rate limiting.
- With more time, I would add integration tests against a disposable PostgreSQL database, automated frontend tests, accessible chart-based trends, and deployment configuration.

## Screenshots

![Sweety overview with demo readings](screenshots/overview.png)

![Daily and monthly reports](screenshots/reports.png)

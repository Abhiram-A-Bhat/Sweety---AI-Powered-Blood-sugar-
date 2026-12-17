# Sweety – Blood Glucose Tracker

Sweety lets a person log up to four blood glucose readings a day (fasting and after each meal) and see daily, month-to-date and monthly highs, lows and averages. A doctor can be given read-only access to a patient's reports.

**Stack:** Node.js + Express API, PostgreSQL, React (Vite). Redis and BullMQ power the optional report cache and the daily reminder job. Optional AI features run on [Groq](https://console.groq.com).

![Today view](docs/screenshots/03-today.png)

A 3-minute walk-through of every feature is in [docs/demo/sweety-demo.mp4](docs/demo/sweety-demo.mp4): signing up and logging in, adding readings, every validation message, typing a reading in plain words, editing and deleting, the paginated history, the three reports with the chart, estimated HbA1c and AI explanation, printing, the Ask Sweety assistant, sharing with a doctor and the doctor's view.

## Contents

- [Features and how they map to the brief](#features-and-how-they-map-to-the-brief)
- [AI features (optional)](#ai-features-optional)
- [Quick start with Docker](#quick-start-with-docker)
- [Run it locally without Docker](#run-it-locally-without-docker)
- [Running the tests](#running-the-tests)
- [Environment variables](#environment-variables)
- [API](#api)
- [Project structure](#project-structure)
- [Screenshots](#screenshots)
- [Notes](#notes)

## Features and how they map to the brief

### Required

| Requirement | Where it lives |
| --- | --- |
| Sign up and log in with name, email and password | `POST /api/auth/register`, `POST /api/auth/login`, [AuthPage](client/src/pages/AuthPage.jsx) |
| Passwords hashed with bcrypt | [userService.js](server/src/services/userService.js) (10 rounds) |
| Users only ever see their own readings | Every reading query is scoped by `user_id` from the JWT; another user's reading id returns 404 ([tests](server/tests/readings.test.js)) |
| Add, view, edit and delete readings (date, slot, value in mg/dl) | `/api/readings` CRUD, [TodayPage](client/src/pages/TodayPage.jsx), [ReadingsPage](client/src/pages/ReadingsPage.jsx) |
| Four slots: Morning (fasting), After breakfast, After lunch, After dinner | [slots.js](server/src/utils/slots.js), enforced by a database `CHECK` too |
| "Please enter a glucose value." | Checked in the browser and on the server |
| "Value must be between 40 and 600 mg/dl." (whole numbers) | Same, plus a database `CHECK (value BETWEEN 40 AND 600)` |
| "You already have an After lunch reading for this date." | Server rule + `UNIQUE (user_id, reading_date, slot)`; the form marks taken slots as "Logged" |
| "You can add only 4 readings per day." | Server rule inside a transaction with an advisory lock, so two parallel requests can't both get through |
| "Date cannot be in the future." | Server uses the app time zone (`APP_TIMEZONE`, default Asia/Kolkata); the browser uses local time |
| Errors shown in the UI | Field-level messages with `aria-invalid` and `role="alert"`; server messages are shown on the right field |
| Reports: highest, lowest, average (1 decimal), count | [reportService.js](server/src/services/reportService.js) |
| Daily report lists each reading with its slot | Daily view shows all four slots, with "Not logged" for missing ones |
| Month to date: 1st of the month to the selected date | `GET /api/reports/month-to-date?date=YYYY-MM-DD` |
| Monthly: the whole previous month (15 Oct 2026 → 1–30 Sep 2026) | `GET /api/reports/monthly?date=YYYY-MM-DD` |
| Friendly empty state | "No readings in this period yet." with a button to add a reading |

### Bonus items (all done)

| Bonus | Implementation |
| --- | --- |
| Pagination `GET /readings?page=1&limit=20` | Returns `pagination { page, limit, total, totalPages, hasNext, hasPrev }`; also filters by `from`, `to`, `slot` |
| Line chart (Recharts) | One line per slot plus a bold daily average, with the 70–180 mg/dl band shaded |
| `docker-compose.yml` with Postgres and the app | Postgres, Redis, API and an nginx-served web app: `docker compose up --build` |
| Frontend tests with React Testing Library | [client/src/\_\_tests\_\_](client/src/__tests__) cover every validation message on the reading form, edit mode, server errors and the report view |
| Redis cache for reports, cleared when readings change | Per-user cache keys, invalidated on create, edit and delete. Responses carry `X-Cache: HIT` or `MISS`. Falls back to an in-memory cache when `REDIS_URL` is empty |
| BullMQ job that logs a daily reminder for users with fewer than 4 readings | Repeatable job at `REMINDER_CRON` (default 9 PM) in `APP_TIMEZONE`; saves a reminder per user with the missing slots, shown on the Care team page |
| Doctor role that can view assigned patients' reports | A patient adds a doctor by email on the Care team page and can stop sharing at any time. Doctors get a read-only patient list, reports and readings |

### Extras

- OpenAPI 3 spec with Swagger UI at `/api/docs` ([openapi.yaml](server/openapi.yaml)).
- CSV export of readings (`GET /api/readings/export.csv`), with protection against spreadsheet formula injection.
- Each reading gets a status hint (low, below target, in target, high) and reports show the percentage in target and average per slot.
- Estimated HbA1c on the month-to-date and monthly reports, from the average glucose (shown once there are 10 readings, with a note that a lab test is the real measure).
- Print or save any report as a PDF, for a doctor's visit: the printed page drops the menu and buttons and is headed with the person's name.
- Optional note on each reading (up to 500 characters).
- "Today" view with a four-slot day strip: tap a filled slot to edit, an empty one to add.
- Automated API tests (Jest + Supertest) and frontend tests (React Testing Library), with a GitHub Actions workflow that runs them against real Postgres and Redis.
- Security basics: helmet headers, CORS allow-list, rate limit on login and sign-up, JSON body size limit, generic "Incorrect email or password." message, no secrets in the repo.
- Accessible, mobile-friendly UI: Atkinson Hyperlegible font (designed for low-vision readers), visible keyboard focus, skip link, labelled form fields, reduced-motion support.
- A clinical "meter on a glass tray" design, with no extra UI libraries (plain CSS and two small hooks in [client/src/lib/motion.jsx](client/src/lib/motion.jsx)):
  - Every glucose number sits in a glucose-meter LCD window, with a status light on each slot.
  - Panels, tables and dialogs are frosted glass; buttons, slot keys and tabs are soft plastic that sinks when pressed.
  - Motion matches the action: a blood drop lands when a reading is saved and the meter counts up to the value, an edited value flickers, a deleted value fades away, a refused field shakes, report numbers count up, chart lines sweep in, rows slide in from the side you paged towards and fold away when deleted.
  - Deleting asks first in a styled dialog. Everything stops moving for people who set "reduce motion" on their device.

## AI features (optional)

Three AI features show up when `GROQ_API_KEY` is set. Without a key they are hidden and the rest of the app works exactly the same.

| Feature | Where | What it does |
| --- | --- | --- |
| Explain this report | Under each report | A short plain-language reading of the report: which time slot runs highest, how many readings were in target, any lows, and one practical tip. Cached with the report and cleared when a reading changes. |
| Type a reading | Today page | "142 after lunch yesterday" fills in the date, slot and value. You check the form and press Save, so every normal rule still applies. Strict JSON output keeps the answer in the expected shape. |
| Explain for doctors | Doctor's patient view | The same button on a patient's report, written as a short clinical summary for the doctor. Only for patients who shared their reports with that doctor. |
| Ask Sweety | Ask Sweety page | A chat assistant that explains blood glucose topics and answers questions about your own readings. It remembers useful things you tell it, such as your routine, and a panel shows every note with a Forget button. |

**How Ask Sweety stays personal.** Every reply starts from the safety rules, the notes it keeps about you and a summary of your last 14 days. It can also call four tools: look up readings, look up a report, save a note and forget a note. The tools always run for the signed-in user, so it can never reach anyone else's data, and none of them can change readings. "Learning" means these notes plus your live data on every turn. No model is trained on your data.

**Safety.** The assistant never diagnoses or suggests changing any medicine or dose. For readings under 54 mg/dl or symptoms of a low, it tells you to treat it now and get help. Every AI answer is labelled "Written by AI from your readings. Not medical advice."

**What goes to Groq, and when.** Only when you press a button or send a message:
- Explain: the report's figures (averages, counts, highs and lows). Never your name, email or notes.
- Type a reading: the words you typed and today's date.
- Ask Sweety: your message, the recent conversation, your first name, the notes it keeps and a summary of your recent readings.

**Setup.** Put `GROQ_API_KEY=...` in `.env` (get a key at [console.groq.com](https://console.groq.com)) and restart the server. `GROQ_MODEL` defaults to `openai/gpt-oss-120b`, which supports tool calls and strict JSON output on Groq. AI requests are limited to 20 a minute per user.

**Why not Hermes Agent?** Hermes Agent (Nous Research) is built around one person's agent: per-user memory would need a Hermes profile for every Sweety user, a separate Python service, and locking down its terminal and file tools. Sweety uses the same idea (memory notes, live data through tools, a loop the model drives) in a few hundred lines inside the existing Node server. The design is in [docs/design/ai-features.md](docs/design/ai-features.md).

The AI tests use a fake Groq client, so they need no key and cost nothing.

## Quick start with Docker

Needs Docker with Compose.

```bash
docker compose up --build
docker compose exec server npm run seed   # optional: demo users and about 10 weeks of readings
```

- Web app: http://localhost:8080
- API docs: http://localhost:4000/api/docs

Demo logins after seeding:

| Role | Email | Password |
| --- | --- | --- |
| Patient | `demo@sweety.app` | `Demo@1234` |
| Doctor | `doctor@sweety.app` | `Doctor@1234` |

## Run it locally without Docker

Needs Node.js 24 LTS (or 22.22.2 and newer) and PostgreSQL 14 or newer. Redis is optional. Older Node versions, including 20, cannot run the frontend tooling.

### 1. Install

```bash
git clone https://github.com/Abhiram-A-Bhat/Sweety---AI-Powered-Blood-sugar-.git sweety
cd sweety
cp .env.example .env          # then edit DATABASE_URL and JWT_SECRET if needed
npm run install:all           # installs server and client dependencies
```

### 2. Set up the database

```bash
createdb sweety               # or: psql -U postgres -c "CREATE DATABASE sweety"
createdb sweety_test          # used by the API tests
npm run migrate               # creates the tables
npm run seed                  # optional demo data
```

The server also runs pending migrations when it starts.

### 3. Run the server and the client

In two terminals:

```bash
npm run dev:server            # API on http://localhost:4000 (docs at /api/docs)
npm run dev:client            # web app on http://localhost:5173
```

To try the Redis cache and the reminder job locally, set `REDIS_URL=redis://localhost:6379` and `ENABLE_JOBS=true` in `.env`. You can also run the reminder once by hand with `npm --prefix server run reminders:run`.

## Running the tests

```bash
npm test                      # server and client
npm --prefix server test      # API tests (Jest + Supertest), uses TEST_DATABASE_URL
npm --prefix client test      # React Testing Library tests (Vitest)
```

The API tests reset the `sweety_test` database before each file. Set `TEST_REDIS_URL=redis://localhost:6379/15` to also run the Redis cache test.

## Environment variables

All variables live in one `.env` at the repository root (see [.env.example](.env.example)).

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/sweety` | Main database |
| `TEST_DATABASE_URL` | `.../sweety_test` | Database used by the tests |
| `TEST_REDIS_URL` | empty | Set to also run the Redis cache test. That Redis database is wiped |
| `NODE_ENV` | `development` | `production` or `development`. The tests set `test` themselves |
| `JWT_SECRET` | none | Secret for signing login tokens. Required outside tests |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated list of allowed web origins |
| `APP_TIMEZONE` | `Asia/Kolkata` | Time zone used to decide what "today" is |
| `REDIS_URL` | empty | Redis for the report cache and the job queue. Empty means in-memory cache, no job |
| `REPORT_CACHE_TTL_SECONDS` | `300` | How long a cached report lives |
| `ENABLE_JOBS` | `false` | Starts the BullMQ reminder job (needs `REDIS_URL`) |
| `REMINDER_CRON` | `0 21 * * *` | When the reminder job runs, in `APP_TIMEZONE` |
| `GROQ_API_KEY` | empty | Turns on the AI features. Empty means they are hidden |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Groq model for all AI features |
| `VITE_API_URL` | `http://localhost:4000/api` | API address used by the web app |

## API

Full interactive docs are at `/api/docs` when the server runs. All routes except auth and health need `Authorization: Bearer <token>`.

| Method and path | Who | What it does |
| --- | --- | --- |
| `POST /api/auth/register` | anyone | Create an account (`name`, `email`, `password`, optional `role`: `patient` or `doctor`) |
| `POST /api/auth/login` | anyone | Returns `{ token, user }` |
| `GET /api/auth/me` | signed in | The current user |
| `GET /api/readings?page&limit&from&to&slot` | patient | Paginated list, newest first |
| `GET /api/readings/export.csv` | patient | CSV download with the same filters |
| `GET /api/readings/:id` | patient | One reading |
| `POST /api/readings` | patient | Add `{ date, slot, value, note? }` |
| `PUT` or `PATCH /api/readings/:id` | patient | Edit a reading |
| `DELETE /api/readings/:id` | patient | Delete a reading |
| `GET /api/reports/daily?date=` | patient | Daily report |
| `GET /api/reports/month-to-date?date=` | patient | 1st of the month to `date` |
| `GET /api/reports/monthly?date=` | patient | Whole previous month |
| `GET /api/reports/summary` | patient | Today, month to date and last month at once |
| `GET`, `POST /api/care-team/doctors`, `DELETE /api/care-team/doctors/:id` | patient | Share reports with a doctor or stop sharing |
| `GET /api/care-team/reminders` | patient | Reminder log from the daily job |
| `GET /api/doctor/patients` | doctor | Patients who shared with this doctor |
| `GET /api/doctor/patients/:id/reports/:type` | doctor | A patient's report |
| `GET /api/doctor/patients/:id/readings` | doctor | A patient's readings, read-only |
| `POST /api/doctor/patients/:id/reports/:type/explain?date=` | doctor | AI summary of a patient's report, for the doctor |
| `GET /api/ai/status` | signed in | Whether AI features are on |
| `POST /api/ai/reports/:type/explain?date=` | patient | Plain-language explanation of a report |
| `POST /api/ai/parse-reading` | patient | `{ text }` to a reading draft `{ date, slot, value }` (never saved) |
| `GET`, `POST`, `DELETE /api/ai/chat` | patient | Ask Sweety: history, send `{ message }`, clear |
| `DELETE /api/ai/memories/:id` | patient | Forget one of the assistant's notes |

Slots are `morning_fasting`, `after_breakfast`, `after_lunch` and `after_dinner`. Dates are `YYYY-MM-DD`. Errors look like this:

```json
{ "error": { "code": "SLOT_TAKEN", "message": "You already have an After lunch reading for this date.", "field": "slot" } }
```

Validation errors return 422, day-rule conflicts (slot taken, four a day) return 409.

## Project structure

```
server/
  src/
    app.js, index.js         Express app and startup (migrations, jobs, shutdown)
    config.js                Reads .env
    db/                      pg pool and SQL migrations
    routes/                  auth, readings, reports, care team, doctor, ai
    ai/                      Groq client, prompts and the assistant's tools
    services/                business rules, report maths, cache, reminders
    jobs/reminderQueue.js    BullMQ queue and worker
    utils/                   dates, slots, validation messages, errors
  scripts/                   migrate, seed, run reminders once
  tests/                     Jest + Supertest
  openapi.yaml
client/
  src/
    pages/                   Today, All readings, Reports, Care team, doctor pages, auth
    components/              ReadingForm, DayStrip, ReportView, GlucoseChart, ...
    lib/                     API client, slots and client-side validation
    __tests__/               React Testing Library tests
docker-compose.yml
.github/workflows/ci.yml
```

## Screenshots

| | |
| --- | --- |
| ![Log in](docs/screenshots/01-login.png) Log in | ![Today](docs/screenshots/03-today.png) Today, with the four-slot day strip |
| ![Empty value](docs/screenshots/04-validation-empty.png) "Please enter a glucose value." | ![Out of range](docs/screenshots/05-validation-range.png) "Value must be between 40 and 600 mg/dl." |
| ![Slot taken](docs/screenshots/06-validation-slot-taken.png) One reading per slot per day | ![All readings](docs/screenshots/07-readings.png) All readings, paginated and filterable |
| ![Daily report](docs/screenshots/08-report-daily.png) Daily report | ![Month to date](docs/screenshots/09-report-month-to-date.png) Month-to-date report with chart |
| ![Previous month](docs/screenshots/10-report-previous-month.png) Monthly (previous month) report | ![Empty state](docs/screenshots/11-report-empty.png) Empty state |
| ![Care team](docs/screenshots/12-care-team.png) Sharing with a doctor and the reminder log | ![Doctor view](docs/screenshots/14-doctor-patient-report.png) Doctor's read-only view of a patient |
| ![Doctor patients](docs/screenshots/13-doctor-patients.png) Doctor's patient list | ![Mobile](docs/screenshots/15-mobile-today.png) Mobile layout |
| ![API docs](docs/screenshots/16-api-docs.png) Swagger API docs | ![Delete confirmation](docs/screenshots/17-delete-confirm.png) Deleting asks first |

## Notes

### Assumptions

- **Database.** The brief says MERN but asks for PostgreSQL, so the "M" is replaced by Postgres. Readings use a `DATE` column plus a slot, which makes the one-per-slot and four-per-day rules easy to enforce in the database as well as in code.
- **"Today".** The server decides what "today" is in `APP_TIMEZONE` (default Asia/Kolkata), so a reading near midnight is judged the same way for everyone. The browser checks against its own local date first for quick feedback.
- **Which message wins.** When a day already has four readings, "You can add only 4 readings per day." is shown before the slot message, because every slot is taken by then anyway.
- **Values.** Whole numbers only. "120.5" gets the range message, since the brief asks for a whole number between 40 and 600.
- **Monthly report.** "Monthly" means the whole calendar month before the selected date, as in the brief's example. Month to date includes the selected date.
- **Estimated HbA1c.** Uses the ADAG formula, HbA1c % = (average mg/dl + 46.7) / 28.7, only on month-long reports with at least 10 readings. Four finger-prick readings a day give a rougher average than continuous monitoring, so the app labels it as an estimate.
- **Average.** Rounded to one decimal place on the server; the UI always shows one decimal (for example 134.0).
- **Doctor role.** A user picks patient or doctor at sign-up. A doctor sees a patient only after the patient adds the doctor's email, and the patient can remove that access at any time. Doctors can't change anything. In a real product, doctor accounts would be verified by an admin.
- **Status labels.** The low, below target, in target and high labels use common ADA-style ranges (fasting 80–130, after meals under 180, low under 70). They are hints, not medical advice.
- **Reminders.** The job records reminders in the database and logs them. Sending them by email, SMS or push would plug into the same worker.
- **Login tokens.** JWTs are kept in `localStorage` to keep the demo simple.
- **AI.** "Learning from the data" is done with per-user notes and live data on every turn, not model training. Doctors get the report explanation, but not the chat. The AI was tested with a fake Groq client; prompts may need tuning against real answers.

### What I'd improve next

- Stream Ask Sweety's replies as they are written, and add a small set of test questions to check answer quality and safety whenever the prompts change.
- Behind the Docker nginx proxy, the login rate limit sees one shared address, so it applies to everyone together. A real deployment should set Express `trust proxy` and close the direct API port.
- Move the token to an httpOnly cookie with refresh tokens, and add email verification and password reset.
- Let people choose mg/dl or mmol/L, and set their own target ranges.
- Send reminders by email or push notification, with per-user reminder times and time zones.
- Add Playwright end-to-end tests and run them in CI.
- Admin tools for verifying doctors, and an audit log of when a doctor viewed a patient's data.
- Offline support (PWA) so readings can be logged without a connection and synced later.

## License

MIT

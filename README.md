# Traffic Incident Manager

A responsive dashboard for traffic operators to report, monitor, and manage intersection incidents. The React client communicates with a TypeScript REST API backed by SQLite, so incident data survives page reloads and server restarts.

## Requirements

- Node.js 22.13 or newer
- npm 10 or newer

## Run locally

```bash
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The API listens on port `3001`; Vite proxies `/api` requests to it. The first request and every subsequent API request intentionally take five seconds to simulate a slow service. The interface remains usable and shows request progress while waiting.

In Windows PowerShell, use `npm.cmd` and `npx.cmd` if the execution policy blocks the `npm` or `npx` script shims.

The SQLite database is created automatically at `server/data/incidents.db`. Set `DB_PATH` to use a different database file, or `PORT` to change the API port. Neither variable is required for local development.

## Features

- Create, edit, update status, and delete traffic incidents.
- Filter the loaded incident list instantly by severity and status; the REST API also supports server-side filters.
- See the unresolved count across all incidents, regardless of active filters.
- Validate inputs in the browser and API; receive clear errors with retry options.
- Prevent duplicate mutations on the same incident while allowing independent actions in parallel.
- Persist data in SQLite.

## API

All endpoints are prefixed with `/api` and include the five-second delay.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/incidents` | List incidents; optional `severity` and `status` query parameters |
| `POST` | `/api/incidents` | Create an incident (status starts as `Open`) |
| `PATCH` | `/api/incidents/:id` | Update incident fields |
| `DELETE` | `/api/incidents/:id` | Delete an incident |
| `GET` | `/api/health` | Health check |

Incident severities are `Low`, `Medium`, and `High`. Statuses are `Open`, `In Progress`, and `Resolved`. The list response includes `incidents` and a global `unresolvedCount`.

## Quality checks

```bash
npm test
npm run build
npm run test:e2e
```

The frontend loads incidents once and applies filters locally, so changing filters stays responsive while unrelated saves are pending. The REST API independently supports server-side severity and status filters.

The tests are organized to verify the assignment requirements at each layer:

| Requirement | Automated evidence |
| --- | --- |
| Incident list, create, edit, status update, and delete | API tests plus the browser workflow |
| Severity/status filters and unresolved count | API tests plus instant frontend/browser filtering and count changes |
| Invalid input and oversized requests | Frontend validation and API edge-case tests |
| Five-second delay on API requests | Timed backend test against the default delay |
| Responsive UI and responsive request handling | Browser viewport check plus frontend loading/saving tests |
| Persistence after refresh | Browser workflow reloads and verifies the saved incident |
| Errors, retry, duplicate requests, and concurrent independent updates | Focused frontend tests |

The end-to-end test launches the app, verifies create, status, filters, edit, mobile layout, and persistence after refresh, then removes its test incident. Install the Playwright browser once if needed:

```bash
npx playwright install chromium
```

GitHub Actions runs the unit tests, build, and browser-based workflow on pushes to `main` and pull requests.

## Project layout

```text
client/                 React UI, API client, and frontend tests
server/                 Express API, SQLite repository, and backend tests
e2e/                    Playwright end-to-end tests
.github/workflows/      Continuous integration
```

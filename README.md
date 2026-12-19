# OpsPulse

OpsPulse is a cloud service and incident management dashboard for tracking service health and responding to operational incidents. It is built as a React application backed by an Express API and MongoDB through Mongoose.

## Features

- Live dashboard totals for services and incidents, severity/status distributions, service health, recent incidents, and 30-day UTC creation trends.
- Service create, list, edit, and delete workflows with status and text search.
- Incident create, list, edit, and delete workflows, linked to existing services.
- Incident search and combined severity, status, and assignee filters, with an incident activity timeline.
- Simple team roster for incident assignments; assignee labels are not authenticated user accounts.
- Central activity history for service and incident changes, with search, filters, newest-first ordering, and pagination.
- API-side validation, duplicate detection, safe error responses, and protection against deleting services that still have incidents.
- Responsive layout with loading, error, and empty states.
- Atlas verification script that connects, inserts and reads a temporary record, then removes its temporary collection.

## Technologies

- React 18, Vite 6, Tailwind CSS 3, Axios
- Node.js 20.19+, Express 4, express-validator
- MongoDB Atlas and Mongoose 9

## Architecture

```text
client/
  src/
    api/                 Axios API client
    components/          Service and incident management screens
    App.jsx              Responsive navigation and live dashboard
    index.css            Tailwind layers and application styles
server/
  config/                Environment loading and MongoDB connection
  middleware/            Safe API error handling
  models/                Service, Incident, TeamMember, and Activity Mongoose models
  routes/                Health, dashboard, service, incident, team, and activity APIs
  scripts/verify-db.js   Temporary Atlas read/write verification
  test/                  Unit and Atlas-backed API integration tests
```

The server loads its ignored `server/.env` file using a path relative to the server code, connects to MongoDB before listening, and calculates dashboard metrics from stored documents. The client calls the API through Axios; Vite proxies `/api` requests to `http://localhost:5000` during development.

## Setup

Requirements: Node.js 20.19 or later, npm, and an accessible MongoDB Atlas cluster.

1. Install packages from the repository root:

   ```sh
   npm --prefix server install
   npm --prefix client install
   ```

2. Create `server/.env` from the placeholder file. In PowerShell:

   ```powershell
   Copy-Item server/.env.example server/.env
   ```

3. Edit `server/.env` locally and replace the placeholders with your own Atlas URI and database name:

   ```dotenv
   PORT=5000
   MONGO_URI=mongodb+srv://<username>:<password>@<cluster-host>/<database>?retryWrites=true&w=majority
   CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173
   ```

   Percent-encode reserved characters in the username or password as required by MongoDB URI syntax. Keep `server/.env` private; it is excluded by `.gitignore`. Never put real credentials in `.env.example`, source files, screenshots, or issue reports.

4. Start the API and frontend in separate terminals, from the repository root:

   ```sh
   npm --prefix server run dev
   ```

   ```sh
   npm --prefix client run dev
   ```

   Open the Vite URL printed in the client terminal (typically `http://localhost:5173`). The API listens on port 5000 by default.

## API

All responses use JSON unless the response is `204 No Content`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | API and MongoDB connection status |
| `GET` | `/api/dashboard` | Live service and incident totals, category distributions, 30-day daily trends, and six recent incidents |
| `GET` | `/api/services` | List services; optional `search` and `status` filters |
| `GET` | `/api/services/:id` | Read one service |
| `POST` | `/api/services` | Create `{ "name", "description?", "status?" }` |
| `PATCH` | `/api/services/:id` | Update service fields |
| `DELETE` | `/api/services/:id` | Delete a service with no linked incidents; otherwise returns `409` |
| `GET` | `/api/incidents` | List incidents; optional `search`, `severity`, `status`, `service`, `assignedTo`, `page`, and `limit` parameters. Supplying pagination parameters returns `{ incidents, pagination }`; the legacy response remains an array when pagination parameters are omitted. |
| `GET` | `/api/incidents/:id` | Read one incident with its chronological `timeline` |
| `POST` | `/api/incidents` | Create `{ "title", "description", "service", "severity?", "status?", "assignedTo?" }` |
| `PATCH` | `/api/incidents/:id` | Update incident fields |
| `DELETE` | `/api/incidents/:id` | Delete an incident |
| `GET` | `/api/team-members` | List assignable team-member labels |
| `POST` | `/api/team-members` | Add `{ "name" }` to the simple assignment roster |
| `DELETE` | `/api/team-members/:id` | Remove an unassigned team member |
| `GET` | `/api/activities` | Search/filter activity; optional `search`, `entityType`, `action`, `page`, and `limit` |

Service statuses are `operational`, `degraded`, or `down`. Existing legacy outage/maintenance values remain readable and are represented as `down` by the API. Incident severities are `low`, `medium`, `high`, or `critical`; statuses are `open`, `in_progress`, or `resolved`. Older incident status values remain readable and are normalized to the new status names in API responses. The dashboard returns incident totals and category distributions plus daily counts for the last 30 UTC days, derived from stored `createdAt` values. Incident details include their chronological activity timeline. Activity entries are written by API operations and retained after service or incident deletion; actor identity is not authenticated in this application. Team roster entries are assignment labels only and do not represent verified users. Invalid input and references return `400`; missing records return `404`; duplicate names or deletion conflicts return `409`. Unexpected errors do not include database connection details.

## Security and deployment limitations

- Authentication and authorization are not implemented. Team-member names and activity actors are assignment labels or system-generated event metadata, not authenticated identities.
- Do not expose unauthenticated mutation endpoints to an untrusted public network. Production deployment requires an appropriate authentication and authorization boundary, network policy, or private deployment.
- CORS is restricted by `CORS_ORIGIN` when configured. The default development origins are `http://localhost:5173` and `http://127.0.0.1:5173`. CORS does not replace authentication.
- JSON request bodies are limited to 100 KB. API validation limits field lengths and rejects unknown incident fields.
- MongoDB credentials remain in `server/.env`, which is excluded by `.gitignore`. Never publish credentials or environment files.

## Testing

Run the backend tests, including its MongoDB API integration test:

```sh
npm --prefix server test
```

The The integration tests connect using `server/.env`, create uniquely named temporary documents, exercise CRUD, validation, filtering, pagination, dashboard aggregation, and activity logging, then delete test data in `finally` cleanup blocks. They require a working Atlas connection and should not be treated as passed if they are skipped.

Check Atlas connectivity and temporary write/read/cleanup independently:

```sh
npm --prefix server run verify:db
```

This script reports only safe status messages, inserts and reads a temporary record in a unique temporary collection, drops that collection, and disconnects.

Build the production frontend:

```sh
npm --prefix client run build
```

## Screenshots

The following screenshots show the locally running application. The images contain no Atlas credentials or environment files and use temporary/synthetic test data.

![OpsPulse dashboard](/screenshots/Screenshot%202026-12-19%20174013.png)
![OpsPulse incident or service view](/screenshots/Screenshot%202026-12-19%20174241.png)
![OpsPulse activity log](/screenshots/Screenshot%202026-12-19%20174217.png)

## CodeZero development examples

These examples describe work and command results observed during this development session. The independent checks below are reproducible checks for the project owner; they are not claims that the owner has already performed a manual review.

1. **Mongo-backed API:** CodeZero added service, incident, and dashboard routes. `npm --prefix server test` exercises validation, service references, CRUD, filters, pagination, dashboard totals, timeline data, and cleanup against Atlas. The final verification run passed **12/12 tests**. **Independent check:** rerun the backend tests and inspect the API response examples above.
2. **Atlas connectivity verification:** CodeZero ran `npm --prefix server run verify:db`: **connection, temporary insert/read, and test collection removal passed**. **Independent check:** rerun the verification command; it does not display the connection URI.
3. **Live dashboard:** CodeZero connected the React overview to `/api/dashboard` through Axios and added refresh, loading, error, and empty states. `npm --prefix client run build` passed in final verification. **Independent check:** run the app locally and compare displayed totals to the Atlas-backed API response.
4. **Service and incident workflows:** CodeZero added Axios-backed create/edit/delete screens, server-side search, filters, pagination, service linking, and validation feedback. The Atlas API integration tests pass in final verification, and the frontend production build passes. **Independent check:** use the Services and Incidents sections in the local app to create, edit, filter, and remove temporary test records.


5. **Activity history and team management:** CodeZero implemented persistent activity records, chronological incident timelines, team assignments, dashboard analytics, and stale-timeline response protection. The final backend test suite passed **12/12 tests**, and the frontend production build passed. **Independent check:** inspect activity history, incident timelines, team assignments, and dashboard data through the running application and API.

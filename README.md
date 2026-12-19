dashb# OpsPulse – Cloud Service & Incident Management System

OpsPulse is a full-stack MERN application designed to monitor cloud service health, manage operational incidents, coordinate team assignments, and maintain a centralized activity history.

It provides an interactive dashboard where users can monitor service status, track incidents, view operational trends, and manage service-related activities through a responsive interface.

## Key Features

### Dashboard & Analytics
- Live service and incident statistics.
- Service health and incident severity distributions.
- Incident status breakdown and recent incident activity.
- Daily incident trends for the last 30 UTC days.
- Data retrieved from MongoDB through the Express API.

### Service Management
- Create, view, update, and delete services.
- Track operational, degraded, and down statuses.
- Search and filter services.
- Prevent deletion of services linked to existing incidents.

### Incident Management
- Create, update, view, and delete incidents.
- Link incidents to existing services.
- Track severity: Low, Medium, High, and Critical.
- Manage incident status and team assignments.
- Search and filter incidents by severity, status, service, and assignee.
- View chronological incident activity timelines.
- Paginated activity and incident-related workflows.

### Team & Activity Management
- Maintain a simple team assignment roster.
- Assign team-member labels to incidents.
- Record service and incident changes in a centralized activity log.
- Search and filter activity records.
- Display activity in newest-first order with pagination.
- Preserve activity history after service or incident deletion.

### Reliability & User Experience
- Server-side input validation.
- Duplicate record detection.
- Centralized API error handling.
- Loading, error, and empty states.
- Retry actions when API requests fail.
- Responsive layouts for desktop, tablet, and mobile screens.
- Protection against deleting services with linked incidents.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, Vite 6 |
| Styling | Tailwind CSS 3 |
| API Communication | Axios |
| Backend | Node.js, Express.js 4 |
| Database | MongoDB Atlas |
| ODM | Mongoose 9 |
| Validation | express-validator |
| Testing | Node.js test runner and API integration tests |
| Version Control | Git and GitHub |

## Application Architecture

OpsPulse follows a client-server architecture.

```text
                 React Frontend
                 (Vite + Tailwind)
                        |
                        | Axios HTTP Requests
                        |
                 Express REST API
                        |
              Validation & Middleware
                        |
                   Mongoose ODM
                        |
                  MongoDB Atlas
                        |
       ---------------------------------
       |          |          |         |
    Services   Incidents   Team     Activities
                          Members
```

### Project Structure

```text
OpsPulse/
│
├── client/
│   └── src/
│       ├── api/                 # Axios API client
│       ├── components/          # Application components
│       ├── App.jsx              # Main application and dashboard
│       └── index.css            # Application styling
│
├── server/
│   ├── config/                  # Environment and database setup
│   ├── middleware/              # API error handling
│   ├── models/                  # Mongoose database models
│   ├── routes/                  # REST API endpoints
│   ├── scripts/                 # Database verification scripts
│   └── test/                    # Backend integration tests
│
├── screenshots/                 # Application screenshots
├── .gitignore
└── README.md
```

## Getting Started

### Prerequisites

Install the following before running the project:

- Node.js 20.19 or later
- npm
- MongoDB Atlas account and database
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/Ansu-kumar33/OpsPulse.git
cd OpsPulse
```

### 2. Install Dependencies

From the project root:

```bash
npm --prefix server install
npm --prefix client install
```

### 3. Configure Environment Variables

Create your local environment file:

```powershell
Copy-Item server/.env.example server/.env
```

Open `server/.env` and configure your MongoDB connection:

```dotenv
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster-host>/<database>?retryWrites=true&w=majority
```

Replace the placeholders with your own MongoDB Atlas credentials.

**Important:** Keep `server/.env` private. It is excluded from Git through `.gitignore`. Never commit database credentials or other secrets.

### 4. Start the Backend

Open a terminal at the project root:

```bash
npm --prefix server run dev
```

The API runs on:

```text
http://localhost:5000
```

### 5. Start the Frontend

Open another terminal:

```bash
npm --prefix client run dev
```

Open the Vite development URL displayed in the terminal, typically:

```text
http://localhost:5173
```

The frontend communicates with the backend through Axios, with Vite proxying `/api` requests during development.

## REST API Documentation

All API responses use JSON unless the response is `204 No Content`.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check API and database status |
| GET | `/api/dashboard` | Retrieve dashboard analytics |
| GET | `/api/services` | Retrieve services |
| GET | `/api/services/:id` | Retrieve a service |
| POST | `/api/services` | Create a service |
| PATCH | `/api/services/:id` | Update a service |
| DELETE | `/api/services/:id` | Delete a service |
| GET | `/api/incidents` | Retrieve incidents |
| GET | `/api/incidents/:id` | Retrieve incident details and timeline |
| POST | `/api/incidents` | Create an incident |
| PATCH | `/api/incidents/:id` | Update an incident |
| DELETE | `/api/incidents/:id` | Delete an incident |
| GET | `/api/team-members` | Retrieve team members |
| POST | `/api/team-members` | Add a team member |
| DELETE | `/api/team-members/:id` | Remove a team member |
| GET | `/api/activities` | Retrieve activity history |

### API Capabilities

- Service filtering by search term and status.
- Incident filtering by search, severity, status, service, and assignee.
- Activity filtering by search term, entity type, and action.
- Pagination using `page` and `limit` parameters where supported.
- Validation of request data and referenced records.
- Consistent handling of missing records, duplicates, and deletion conflicts.

### Response Status Codes

| Status | Meaning |
|---|---|
| 200 | Request successful |
| 201 | Resource created |
| 204 | Resource deleted successfully |
| 400 | Invalid input or reference |
| 404 | Resource not found |
| 409 | Duplicate record or deletion conflict |
| 500 | Unexpected server error |

## Testing & Verification

Testing was performed to verify backend workflows, database operations, and frontend production compilation.

### Backend Tests

Run:

```bash
npm --prefix server test
```

**Latest reported result:**
- 12 tests passed.
- 0 tests failed.

The integration tests cover important API workflows, including CRUD operations, validation, filtering, service references, dashboard aggregation, and test-data cleanup.

The integration tests require a working MongoDB Atlas connection. A skipped integration test should not be counted as a successful test.

### MongoDB Atlas Verification

Run:

```bash
npm --prefix server run verify:db
```

This script:
1. Connects to MongoDB Atlas.
2. Creates a temporary collection.
3. Inserts and reads a test record.
4. Removes the temporary collection.
5. Disconnects from the database.

### Frontend Production Build

Run:

```bash
npm --prefix client run build
```

The production build completed successfully during final verification.

## Development with Code0

Code0 was used as an AI-assisted development tool during the implementation and improvement of OpsPulse.

The following examples describe the development activities and verification performed during the project.

### 1. Backend API and Database Integration
- Developed service, incident, and dashboard API workflows.
- Connected Express routes to MongoDB using Mongoose.
- Added validation, duplicate detection, and error handling.
- Verified API workflows through backend integration tests.

### 2. Dashboard and Analytics
- Connected dashboard components to live API data.
- Implemented service and incident statistics.
- Added severity, status, and service-health distributions.
- Added recent incidents and 30-day incident trends.
- Verified the frontend production build and manually inspected the dashboard.

### 3. Incident, Service, and Team Workflows
- Implemented service and incident CRUD operations.
- Added search and filtering functionality.
- Connected incidents to services.
- Implemented team assignment and incident timelines.
- Verified backend workflows through integration tests.

### 4. Activity History and Pagination
- Implemented persistent activity records.
- Added activity search, filtering, and pagination.
- Prevented duplicate incident activity events.
- Added paginated incident listing and chronological timelines.
- Added test cleanup to improve integration-test reliability.

### 5. Reliability, Responsiveness, and Final Verification
- Improved loading, error, empty, and retry states.
- Improved responsive layouts for smaller screens.
- Added protection against stale incident timeline responses.
- Reviewed API security settings and documented authentication limitations.
- Updated project documentation and setup instructions.

**Independent verification:** Project checks included backend tests, frontend production builds, Git whitespace checks, and MongoDB Atlas read/write verification. Browser-level automated testing was not configured.

## Known Limitations

- Authentication and role-based authorization are not implemented.
- API mutation endpoints are publicly accessible and should not be exposed to the public internet without additional security controls.
- Team-member entries are assignment labels, not authenticated user accounts.
- Activity actor names are not verified identities.
- Existing incidents do not automatically receive historical timeline entries for changes made before timeline tracking was introduced.
- Dashboard charts display empty states when there is no corresponding incident data.
- Automated frontend component and browser tests are not currently configured.

## Future Improvements

- Add user authentication and role-based access control.
- Introduce real-time incident notifications.
- Add automated frontend and end-to-end testing.
- Implement audit trails with authenticated user identities.
- Add deployment and production monitoring.
- Improve dashboard reporting and export functionality.

## Project Information

**Project:** OpsPulse – Cloud Service & Incident Management System  
**Category:** Full-Stack Web Development  
**Architecture:** MERN Stack  
**Database:** MongoDB Atlas  
**Development Assistance:** Code0

**GitHub Repository:**

https://github.com/Ansu-kumar33/OpsPulse

---

*Built as a practical full-stack development project to explore service monitoring, incident management, REST API development, database integration, and AI-assisted software development.*oard data through the running application and API.

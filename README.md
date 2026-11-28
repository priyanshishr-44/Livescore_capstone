# LiveScore – Local Tournament Scoreboard

**Tagline:** *Every Match. Every Moment. Live.*

A full-stack MERN + Socket.IO sports tournament management and real-time live scoring platform supporting **Cricket**, **Football**, and **Kabaddi**.

---

## Features

- **Real-Time Live Scoring (Socket.IO)**: Match-specific WebSocket rooms (`match:<matchId>`) broadcast every run, wicket, extra, goal, card, raid, tackle, and clock update instantaneously to all connected viewers.
- **Role-Based Access Control (RBAC)**:
  - **Organiser**: Create/edit/delete tournaments, register teams and squad rosters, schedule fixtures, and assign official scorers.
  - **Scorer**: Start assigned matches, operate sport-specific live scoring consoles, and submit final results.
  - **Viewer**: Follow live scoreboards, browse approved tournaments, inspect team rosters/history, and view aggregated points tables.
  - **Admin**: Approve/reject/suspend tournaments, manage registered user roles/statuses, and monitor real database platform statistics.
- **MongoDB Aggregation Points Table**: Automatic standings calculation (`Played`, `Won`, `Lost`, `Drawn`, `Score Diff`, `Points`) computed directly from completed `Match` records.
- **Security**: `bcryptjs` password hashing, short-lived JWT access tokens kept in memory, `HttpOnly; Secure; SameSite=None` refresh token rotation, and strict server-side ownership & scorer authorization checks.

---

## Tech Stack

- **Frontend**: React 19, Vite, TypeScript, React Router DOM, Context API, Tailwind CSS v4, Socket.IO Client
- **Backend**: Node.js, Express.js, Mongoose (MongoDB), Socket.IO, JWT, bcryptjs, Helmet, Cookie-Parser
- **Database**: MongoDB (Atlas via `MONGODB_URI` or automatic persistent local MongoDB fallback)

---

## Project Structure

```
├── backend/
│   ├── config/          # Environment & MongoDB connection
│   ├── controllers/     # Auth, Tournament, Team, Match, Scoring, Stats, Admin
│   ├── middleware/      # JWT auth, RBAC authorization, centralized error handler
│   ├── models/          # User, Tournament, Team, Match, Notification schemas
│   ├── routes/          # Express REST API routers
│   ├── services/        # Sport scoring engine & MongoDB aggregation standings
│   ├── sockets/         # Socket.IO match room & dashboard broadcaster
│   └── utils/           # JWT token helpers & input validation
├── src/
│   ├── assets/          # Generated sports photography & image map
│   ├── components/      # TeamEmblem, ProtectedRoute, MatchScoreUtils
│   ├── context/         # AuthContext, ToastContext
│   ├── hooks/           # Socket.IO React hooks
│   ├── layouts/         # DashboardLayout (Sidebar + Topbar + Notifications)
│   ├── pages/           # Public pages & 4 role-specific dashboards
│   ├── services/        # Fetch API client with automatic token rotation
│   └── types/           # TypeScript domain models
├── postman/
│   └── LiveScore_Postman_Collection.json
└── server.ts            # Unified Express + Socket.IO + Vite server (Port 3000)
```

---

## Database ER Diagram

```mermaid
erDiagram
    USER ||--o{ TOURNAMENT : organises
    USER ||--o{ MATCH : scores
    TOURNAMENT ||--o{ TEAM : contains
    TOURNAMENT ||--o{ MATCH : hosts
    TEAM ||--o{ MATCH : participates_as_teamA
    TEAM ||--o{ MATCH : participates_as_teamB

    USER {
        ObjectId _id PK
        string name
        string email UK
        string passwordHash
        string role
        boolean isActive
    }
    TOURNAMENT {
        ObjectId _id PK
        string name
        string sport
        string location
        string format
        string status
        ObjectId organiser FK
    }
    TEAM {
        ObjectId _id PK
        string name
        string shortName
        ObjectId tournament FK
        string captainName
        array players
    }
    MATCH {
        ObjectId _id PK
        ObjectId tournament FK
        ObjectId teamA FK
        ObjectId teamB FK
        ObjectId scorer FK
        string status
        object cricket
        object football
        object kabaddi
        array events
    }
```

---

## Environment Variables

Configure variables in `.env` (see `.env.example`):

- `MONGODB_URI` *(optional)*: MongoDB Atlas connection URI. When omitted, a persistent local MongoDB instance runs automatically in `.mongodb-data/`.
- `JWT_ACCESS_SECRET` *(optional)*: Signing secret for 15-minute access tokens.
- `JWT_REFRESH_SECRET` *(optional)*: Signing secret for 7-day rotating refresh tokens.
- `ADMIN_PASSCODE` *(optional)*: Passcode required when registering additional Admin accounts after the first Admin is claimed.

---

## Installation & Running

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm start
```

---

## REST API Overview

| Group | Endpoint | Auth / Role |
| :--- | :--- | :--- |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me` | Public / Authenticated |
| Tournaments | `GET /api/tournaments`, `POST /api/tournaments`, `PUT /api/tournaments/:id`, `DELETE /api/tournaments/:id` | Public / Organiser, Admin |
| Moderation | `PATCH /api/tournaments/:id/approve`, `PATCH /api/tournaments/:id/reject` | Admin |
| Teams | `GET /api/teams`, `GET /api/teams/:id`, `POST /api/teams`, `PUT /api/teams/:id`, `DELETE /api/teams/:id` | Public / Organiser, Admin |
| Matches | `GET /api/matches`, `GET /api/matches/:id`, `POST /api/matches`, `PATCH /api/matches/:id/start`, `PATCH /api/matches/:id/complete` | Public / Organiser, Scorer, Admin |
| Live Scoring | `GET /api/scoring/:matchId`, `POST /api/scoring/:matchId/action` | Public / Assigned Scorer, Admin |
| Statistics | `GET /api/stats/standings/:tournamentId`, `GET /api/stats/top-teams`, `GET /api/stats/highlights`, `GET /api/stats/notifications` | Public / Authenticated |
| Admin | `GET /api/admin/stats`, `GET /api/admin/users`, `PATCH /api/admin/users/:id` | Admin |

---

## Socket.IO Events

- Client emits `match:join` (`matchId`) to subscribe to a specific match room.
- Client emits `match:leave` (`matchId`) when leaving the match view.
- Server emits `match:updated` to `match:<matchId>` and `dashboard:match_updated` to `dashboard:live` whenever a score, timer, half, or match status changes.
- Server emits `notification:new` on tournament approvals, scorer assignments, match kickoffs, and final results.

---

## Postman Collection

Import `postman/LiveScore_Postman_Collection.json` into Postman and set the `baseUrl` collection variable (default `http://localhost:3000`).

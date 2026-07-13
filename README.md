# AI Task Processing Platform

A production-ready task processing platform built on the MERN stack with an asynchronous
Python worker. Authenticated users create text-processing tasks, execute them
asynchronously through a Redis Stream, and monitor status, execution logs, and results in
real time.

## Architecture

```
┌──────────┐     ┌─────────────────┐     ┌───────────────┐
│ React SPA│────▶│ Node.js/Express │────▶│ Redis Stream  │
│ (nginx)  │     │  REST API (JWT) │     │ (consumer grp)│
└──────────┘     └────────┬────────┘     └───────┬───────┘
                          │                      │
                          ▼                      ▼
                    ┌──────────┐         ┌───────────────┐
                    │ MongoDB  │◀────────│ Python Worker │
                    │          │         │ (scalable)    │
                    └──────────┘         └───────────────┘
```

| Component  | Technology                                | Purpose                                   |
|------------|-------------------------------------------|-------------------------------------------|
| `frontend` | React 18 + Vite + TypeScript + Tailwind   | SPA served by unprivileged nginx          |
| `backend`  | Node.js 20 + Express + TypeScript         | REST API, auth, task management, queueing |
| `worker`   | Python 3.13                               | Consumes tasks, executes operations       |
| `mongo`    | MongoDB 7                                 | Users, tasks, logs, results               |
| `redis`    | Redis 7                                   | Task queue (Redis Stream + consumer group)|

### Task lifecycle

1. User clicks **Run Task** → API sets the task to `pending`, appends a log entry, and
   `XADD`s the task id to the `tasks:stream` Redis Stream.
2. A Python worker reads it via `XREADGROUP` (consumer group `task-workers`), sets the
   status to `running`, and executes the operation (uppercase / lowercase / reverse /
   word count).
3. The result and execution logs are persisted to MongoDB and the final status becomes
   `success` or `failed`. Only then is the message `XACK`ed.
4. If a worker dies mid-task, `XAUTOCLAIM` re-delivers the unacknowledged message to a
   healthy worker after 60 s — no task is lost.

## Repositories

- **Application repository** (this repo): source code, Dockerfiles, docker-compose, CI.
- **Infrastructure repository**: Kubernetes manifests consumed by Argo CD (GitOps).

## Running locally

### Option 1 — Docker Compose (recommended)

Prerequisites: Docker Desktop.

```bash
cp .env.example .env          # optionally edit JWT_SECRET
docker compose up --build
```

| Service  | URL                        |
|----------|----------------------------|
| Frontend | http://localhost:3000      |
| API      | http://localhost:5000      |
| MongoDB  | mongodb://localhost:27017  |
| Redis    | redis://localhost:6379     |

Scale workers locally:

```bash
docker compose up --scale worker=3
```

### Option 2 — bare processes (hot reload)

Prerequisites: Node 20+, Python 3.11+, and running MongoDB + Redis instances
(e.g. `docker compose up mongo redis`).

```bash
# API
cd backend && npm install && npm run dev

# Worker
cd worker && pip install -r requirements.txt && python worker.py

# Frontend (proxies /api to localhost:5000)
cd frontend && npm install && npm run dev
```

Open http://localhost:3000, register an account, create a task, and run it.

## Configuration

All configuration is environment-driven; no secrets are committed.

| Variable         | Service         | Default                                     | Description                        |
|------------------|-----------------|---------------------------------------------|------------------------------------|
| `PORT`           | backend         | `5000`                                      | API listen port                    |
| `MONGO_URI`      | backend, worker | `mongodb://localhost:27017/ai-task-platform`| MongoDB connection string          |
| `REDIS_URL`      | backend, worker | `redis://localhost:6379`                    | Redis connection string            |
| `JWT_SECRET`     | backend         | dev-only fallback (required in production)  | JWT signing secret                 |
| `JWT_EXPIRES_IN` | backend         | `1d`                                        | Token lifetime                     |
| `TASK_STREAM`    | backend, worker | `tasks:stream`                              | Redis Stream key                   |
| `TASK_GROUP`     | worker          | `task-workers`                              | Redis consumer group               |
| `CORS_ORIGIN`    | backend         | `*`                                         | Allowed CORS origin                |

## API reference

All `/api/tasks` routes require an `Authorization: Bearer <token>` header.

| Method   | Path                 | Description                                |
|----------|----------------------|--------------------------------------------|
| `POST`   | `/api/auth/register` | Create account → `{ token, user }`         |
| `POST`   | `/api/auth/login`    | Sign in → `{ token, user }`                |
| `GET`    | `/api/auth/me`       | Current user                               |
| `POST`   | `/api/tasks`         | Create task (`title`, `inputText`, `operation`) |
| `GET`    | `/api/tasks`         | List own tasks (`?status=`, `?page=`)      |
| `GET`    | `/api/tasks/:id`     | Task detail incl. logs and result          |
| `POST`   | `/api/tasks/:id/run` | Queue the task for asynchronous execution  |
| `DELETE` | `/api/tasks/:id`     | Delete a non-running task                  |
| `GET`    | `/healthz`           | Liveness (no auth)                         |
| `GET`    | `/readyz`            | Readiness — checks MongoDB + Redis (no auth) |

Supported operations: `uppercase`, `lowercase`, `reverse`, `wordcount`.

## Security

- Passwords hashed with **bcrypt** (12 rounds); constant-time compare on login.
- **JWT** authentication; tasks are always scoped to the authenticated user.
- **Helmet** security headers and **API rate limiting** (stricter on auth endpoints).
- No hardcoded secrets — configuration via environment variables / Kubernetes Secrets.
- All containers run as **non-root** users; images use multi-stage builds.

## Quality checks

```bash
cd backend  && npm run lint && npm run build   # ESLint + tsc
cd frontend && npm run lint && npm run build   # ESLint + tsc + vite build
```

## Deployment

Kubernetes manifests live in the infrastructure repository and are synced by Argo CD.
The CI pipeline (GitHub Actions) lints, builds and pushes images to GHCR, then bumps the
image tags in the infrastructure repository, which Argo CD auto-syncs to the cluster.
See the infrastructure repository README for cluster setup (k3d) and Argo CD
installation steps.

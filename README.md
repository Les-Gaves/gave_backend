# gave_backend

Express-based REST API built with TypeScript, Prisma ORM, PostgreSQL (Prisma ORM, and Firebase Authentication.

## Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- npm

## Installation

Install project dependencies:

```bash
npm install
```

## Environment Configuration

Copy the example environment configuration:

```bash
cp .env.example .env
```

Key environment variables:
- `PORT`: Server port (default: `3000`)
- `NODE_ENV`: Application environment (`development` / `production`)
- `DATABASE_URL`: PostgreSQL connection URL (e.g. `postgresql://user:pass@host:port/db?schema=public`)
- `DATABASE_URL`: PostgreSQL connection URL (e.g. `postgresql://user:pass@host:port/db?schema=public` or Cloud SQL socket URI)
- `GCS_BUCKET_NAME`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_APPLICATION_CREDENTIALS`: Google Cloud Storage configuration
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`: Firebase Admin authentication credentials

## Prisma ORM Commands

Generate Prisma client:

```bash
npm run prisma:generate
```

Run database migrations:

```bash
npm run prisma:migrate
```

Open Prisma Studio:

```bash
npm run prisma:studio
```

## Running the Application

### Development (Live Reload)

```bash
npm run dev
```

### Build

Generate Prisma client and compileGenerate Prisma client and compile TypeScript to JavaScript (`dist/`):

```bash
npm run build
```

### Production

Run the compiled application:

```bash
npm start
```

### Start with custom port

```bash
PORT=8080 npm start
```

### Start with debug logs enabled

```bash
DEBUG=gave_backend:* npm run dev
```

## API Endpoints

| Method | Endpoint | Auth Required | Description | Response Example |
|---|---|---|---|---|
| `GET` | `/` | No | Root endpoint | `{"title":"Express"}` |
| `GET` | `/users` | No | Users resource endpoint | `{"message":"respond with a resource"}` |
| `GET` | `/users/me` | Yes (`Bearer <token>`) | Current authenticated user | `{"user":{"uid":"...","email":"..."}}` |

## Testing Endpoints

Test public endpoints:

```bash
# Root endpoint
curl http://localhost:3000/

# Users endpoint
curl http://localhost:3000/users

# 404 handler test
curl http://localhost:3000/not-found
```

Test authenticated endpoint:

```bash
# Without token (returns 401)
curl http://localhost:3000/users/me

# With Firebase ID token
curl -H "Authorization: Bearer <FIREBASE_ID_TOKEN>" http://localhost:3000/users/me
```

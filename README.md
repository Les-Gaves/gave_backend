# gave_backend

Express-based REST API built with TypeScript, Prisma ORM, PostgreSQL and Firebase Authentication.

## Prerequisites

- [Node.js](https://nodejs.org/) (v20.19+, required by Prisma 7)
- npm
- Docker (optional, for a local PostgreSQL database)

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
- `DATABASE_URL`: PostgreSQL connection URL (e.g. `postgresql://user:pass@host:port/db?schema=public`, or a Cloud SQL socket URI)
- `DB_POOL_MAX`: Maximum PostgreSQL pool connections per instance for `PrismaPg` (default: `5`)
- `CORS_ORIGINS`: Comma-separated list of allowed frontend origins (`http://localhost:*` is always allowed)
- `GCS_BUCKET_NAME`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_APPLICATION_CREDENTIALS`: Google Cloud Storage configuration
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`: Firebase Admin credentials. The private key must be on a single line, wrapped in double quotes, with the literal `\n` sequences from the service account JSON file.

Never commit the `.env` file or the service account JSON file.

## Local Database

Start a disposable PostgreSQL instance with Docker:

```bash
docker run -d --name gave-pg -e POSTGRES_USER=gave -e POSTGRES_PASSWORD=gave \
  -e POSTGRES_DB=gave_db -p 5432:5432 postgres:16
```

Then set this in `.env`:

```
DATABASE_URL=postgresql://gave:gave@127.0.0.1:5432/gave_db?schema=public
```

If port 5432 is already in use, run the container with `-p 5433:5432` and use `5433` in the URL. Then create the tables and generate the client:

```bash
npm run prisma:migrate
npm run prisma:generate
```

## First Administrator

User roles are stored in the database. After the account has called `POST /api/users/sync` once, promote it with:

```sql
UPDATE users SET role = 'admin' WHERE email = 'user@example.com';
```

With the local Docker database:

```bash
docker exec gave-pg psql -U gave -d gave_db \
  -c "UPDATE users SET role='admin' WHERE email='user@example.com';"
```

## Prisma ORM Commands

Generate the Prisma client:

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

### Development (live reload)

```bash
npm run dev
```

### Build

Generate the Prisma client and compile TypeScript to JavaScript (`dist/`):

```bash
npm run build
```

### Production

Run the compiled application:

```bash
npm start
```

### Custom port

```bash
PORT=8080 npm start
```

### Debug logs

```bash
DEBUG=gave_backend:* npm run dev
```

## API Endpoints

Base URL: `/api` (except `/` and `/health`).
Authentication: `Authorization: Bearer <Firebase_ID_token>`.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/` | Public | Root endpoint |
| GET | `/health` | Public | Database and bucket status (200 / 503) |
| POST | `/api/users/sync` | User | Creates the user and their cart on first call |
| GET | `/api/users/me` | User | Profile and `cart_id` |
| GET | `/api/categories` | Public | List of categories |
| GET | `/api/articles?category_id=` | Public | List of articles (optional category filter) |
| POST | `/api/articles` | Admin | Creates an article |
| GET | `/api/cart` | User | Active cart with articles and subtotal |
| POST | `/api/cart/items` | User | Adds an article `{ article_id, quantity }` |
| PUT | `/api/cart/items/:id` | User | Updates the quantity `{ quantity }` |
| DELETE | `/api/cart/items/:id` | User | Removes a cart line |
| POST | `/api/orders` | User | Turns the active cart into an order `{ shipping_address }` |
| GET | `/api/orders` | User / Admin | Own orders (admin: all orders) |
| PATCH | `/api/orders/:id/status` | Admin | Updates the order status `{ status }` |
| POST | `/api/files/upload-url` | Admin | Signed upload URL `{ filename, content_type }` |
| POST | `/api/files/confirm` | Admin | Links an uploaded file to an article `{ article_id, path }` |
| GET | `/api/files/read-url?path=` | Public | Signed read URL |

Order statuses: `pending`, `paid`, `processing`, `shipped`, `delivered`, `cancelled`, `refunded`.
The `validated_at` timestamp is set once, the first time an order reaches `paid`, `processing`, `shipped` or `delivered`.

## Testing Endpoints

Public endpoints:

```bash
curl http://localhost:3000/
curl http://localhost:3000/health
curl http://localhost:3000/api/categories
curl http://localhost:3000/api/articles
```

Authenticated endpoints. First get a Firebase ID token (replace `WEB_API_KEY` with the web API key of the Firebase project):

```bash
TOKEN=$(curl -s -X POST \
  "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=WEB_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","password":"PASSWORD","returnSecureToken":true}' \
  | python3 -c 'import sys,json; print(json.load(sys.stdin)["idToken"])')
```

Then call the API:

```bash
curl -X POST -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/users/sync
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/cart
curl -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"article_id":1,"quantity":2}' http://localhost:3000/api/cart/items
curl -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"shipping_address":"12 Main Street, Pau"}' http://localhost:3000/api/orders
```

Without a token, protected endpoints return `401`. The token expires after one hour.


## Deployment (CI/CD)
 
The backend is built and deployed to **Cloud Run** by **Cloud Build** (`cloudbuild.yaml`) on every push to `main`:
 
1. `docker build` of the image (see `Dockerfile`), tagged with the commit SHA and `latest`
2. `docker push` to Artifact Registry (`europe-west9-docker.pkg.dev/<project>/gave-repo/backend`)
3. `gcloud run deploy gave-backend` in `europe-west9` (co-located with Cloud SQL) under the dedicated least-privilege service account `gave-backend-sa@gave-64.iam.gserviceaccount.com`
Manual run: **Cloud Build → Triggers → Run** (branch `main`).
 
Cloud Run injects `PORT=8080`; the container only starts the server (`node dist/bin/www.js`).
`DATABASE_URL` and `FIREBASE_PRIVATE_KEY` come from Secret Manager. On Cloud Run the database is reached through the Cloud SQL socket:
 
```
postgresql://USER:PASS@localhost/DB?host=/cloudsql/<project>:europe-west9:<instance>
```
 
## Database migrations in production
 
Migrations are **not** applied at container startup (a slow or failing migration would prevent the port from opening and break cold starts). Apply them separately when `schema.prisma` changes, for example with a Cloud Run Job running:
 
```
node_modules/.bin/prisma migrate deploy
```
 
(with the `DATABASE_URL` secret and the Cloud SQL connection attached), or locally through the Cloud SQL Auth Proxy.
 
## Scalability settings
 
| Setting | Value |
|---|---|
| Region | `europe-west9` (Paris, co-located with Cloud SQL) |
| Concurrency (`--concurrency`) | 50 requests / instance |
| Min instances | 0 (scale to zero) |
| Max instances | 8 |
| CPU / memory | 1 vCPU / 512 MiB (`--cpu-throttling`, `--cpu-boost`) |
| `PrismaPg` pool (`DB_POOL_MAX`) | 5 connections / instance |
| Signed image URLs | In-memory cache (55 min TTL) + inlined in `GET /api/articles` |
 
Connection budget: 8 instances x 5 connections = **40 connections max**, which stays below the Cloud SQL `max_connections`.
 
## Load testing
 
A [k6](https://k6.io) scenario is provided in `loadtest/k6-load.js`. It ramps the arrival rate from 10 to 200 requests/s (about 14 minutes) on the public routes `/api/articles`, `/api/categories`, `/health` and `/`. Thresholds: error rate < 1 %, p95 < 800 ms.
 
```bash
k6 run -e BASE_URL=https://<cloud-run-url> loadtest/k6-load.js
# or, without installing k6:
docker run --rm -i -e BASE_URL=https://<cloud-run-url> grafana/k6 run - < loadtest/k6-load.js
```
 
## Observability
 
Cloud Monitoring metrics to follow during the test (filter `service_name = gave-backend`):
 
- `run.googleapis.com/container/instance_count` : active instances
- `run.googleapis.com/request_count` : requests per second and response codes
- `run.googleapis.com/request_latencies` : p50 / p95 / p99
- `run.googleapis.com/container/cpu/utilizations` and `memory/utilizations`
- `cloudsql.googleapis.com/database/postgresql/num_backends` : open connections
- `cloudsql.googleapis.com/database/cpu/utilization` : Cloud SQL CPU
 

# Document Management Backend

A learning project built with Express, TypeScript, and PostgreSQL. The current API supports registration, login, and a protected profile endpoint. The document upload handler exists in the code, but its router is not mounted yet.

## Set up on a new computer

1. Install Node.js with npm and start Docker with Docker Compose available. Clone the project and install its dependencies.

   ```bash
   git clone https://github.com/Pradyumna-Bhardwaj/document-management-backend.git
   cd document-management-backend
   npm ci
   ```

2. Create a `.env` file in the project root. Use `openssl rand -hex 16` to generate a database password and `openssl rand -hex 32` to generate a separate JWT secret. Replace the placeholders below. Use the same database password in both `POSTGRES_PASSWORD` and `DATABASE_URL`.

   ```dotenv
   POSTGRES_PASSWORD=<database-password>
   DATABASE_URL=postgresql://document_user:<database-password>@localhost:5432/document_management
   JWT_SECRET=<jwt-secret>
   ```

   Compose uses `POSTGRES_PASSWORD` when initializing an empty volume. Express uses `DATABASE_URL` to connect to PostgreSQL and `JWT_SECRET` to sign and verify tokens. Git ignores `.env`.

3. Start PostgreSQL in the background and wait until it accepts connections.

   ```bash
   docker compose up -d
   docker compose ps
   docker compose exec postgres pg_isready -U document_user -d document_management
   ```

   Compose runs PostgreSQL 17 in a container and maps port `5432` on your computer to port `5432` in the container. Express runs on your computer and connects through `localhost:5432`.

4. Create the tables **once per fresh database**, in this order, from the project root.

   ```bash
   docker compose exec -T postgres psql -U document_user -d document_management -v ON_ERROR_STOP=1 < sql/001_create_users.sql
   docker compose exec -T postgres psql -U document_user -d document_management -v ON_ERROR_STOP=1 < sql/002_create_documents.sql
   ```

   Compose creates the database on first initialization. These commands feed your local SQL files to `psql` inside the container to create the tables. The `users` table comes first because `documents.user_id` references it. Keeping these scripts in Git lets each computer build the same schema, including its constraints and indexes.

5. Start Express and check it from another terminal.

   ```bash
   npm run dev
   ```

   ```bash
   curl -i http://localhost:3000/health
   curl -i http://localhost:3000/health/db
   ```

   Both should return HTTP `200`. The second request also checks that Express can query PostgreSQL.

## Create a test user and log in

Run these with Express and PostgreSQL running. You can send the same requests with Postman.

```bash
curl -i http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Test User","email":"test@example.com","password":"test-password-123"}'

curl -i http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","password":"test-password-123"}'
```

A new registration returns `201`. Repeating it with the same email returns `409`. Login returns `200` and a JWT in `data.token`. Replace `YOUR_TOKEN` below with that JWT.

```bash
curl -i http://localhost:3000/auth/me \
  -H 'Authorization: Bearer YOUR_TOKEN'
```

A valid token returns the current user with `200`. A missing or invalid token returns `401`. In these examples, `-d` sends a request body and makes cURL use POST, while `-i` shows the response status and headers.

## Where Docker keeps your data

The container runs PostgreSQL. The named volume `postgres_data` holds its database files and is mounted at `/var/lib/postgresql/data`. Restarting the container or replacing it with `docker compose down` followed by `docker compose up -d` keeps the volume. `docker compose down -v` deletes it and the local database data.

GitHub carries the code and SQL files. Each computer gets its own volume, so a fresh setup has the same tables and its own test users. Uploaded files are stored separately under `uploads/`.

If you ever want to move existing data, export it on the original computer:

```bash
docker compose exec -T postgres pg_dump -U document_user -d document_management -Fc > document_management.dump
```

Transfer the dump privately. It contains database data, including password hashes. On the destination computer, start PostgreSQL with an empty database and restore the dump **before** running any schema scripts:

```bash
docker compose exec -T postgres pg_restore -U document_user -d document_management --exit-on-error < document_management.dump
```

The dump already contains the schema. If you also have uploaded files, transfer `uploads/` separately.

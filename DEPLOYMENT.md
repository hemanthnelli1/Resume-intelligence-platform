# Deployment

## Local

Follow [README](README.md) for the SQLite setup. `docker compose up --build` starts Gunicorn and PostgreSQL 16 at [localhost:8075](http://127.0.0.1:8075). Only the loopback web port is exposed. Compose uses development cookie settings and a local volume. Override the development password with a URL-safe `POSTGRES_PASSWORD` before creating the volume. Do not reuse local settings for production. Stop with `docker compose down` to keep the database volume.

The multistage Dockerfile installs frontend packages with `npm ci`, compiles TypeScript and Vite, then copies the built frontend into a non-root Python 3.11 runtime. Docker health probes read `PORT`. The process runs the schema initializer before Gunicorn. One worker and four threads limit initial memory use. Scale only after measuring workload and adding shared rate limits.

## Staging and production

1. Keep the current deployment on its existing branch. Create a separate staging service or use the Docker image with an isolated database. The blueprint disables automatic deployment. Review hosting costs before creating any service.
2. Set `APP_ENV=production` and a unique, stable `SECRET_KEY` of at least 32 characters. Set `DATABASE_URL` to a backed-up PostgreSQL instance with transport protection configured for your provider. The initializer accepts postgres, postgresql or postgresql+psycopg schemes. Avoid ephemeral SQLite for accounts.
3. On Render use Docker runtime, the repository Dockerfile and `/ready` for health checks. Preserve the service's assigned `PORT`. If retaining a native Python service, supply Node 24, run `npm ci && npm run build && pip install -r requirements.txt && python migrate.py`, and run `gunicorn --workers 1 --threads 4 --timeout 120 app:app`. Changing an existing runtime may require a separate service.
4. Add optional [provider settings](AI_INTEGRATION.md). No AI credentials are included. Docker includes checksum-pinned [Tesseract English fast data](https://github.com/tesseract-ocr/tessdata_fast/tree/87416418657359cb625c412a48b6e1d6d41c29bd) and the upstream license. For a native install, point `TESSDATA_PREFIX` to a directory containing eng.traineddata. MiniLM weights are excluded from the lean image. Optional `GITHUB_TOKEN` should grant public read-only access. Reserve `ADMIN_EMAIL` and configure an independent random `ADMIN_TOKEN` only for an operator.
5. Terminate HTTPS at the host. Disable proxy buffering for streaming routes. Set body, timeout and cost limits. Confirm proxy client IP handling, secure cookies, backup and restore, data retention and identity controls before onboarding users.
6. Check `/health` and `/ready`. Run automated tests. Rehearse signup, upload, same-job comparison, account isolation, consent, provider failure, export and deletion on staging. Cold starts and model loading affect first-request latency. Check JSON logs and operator metrics.
7. Deploy to production only after authorization. Preserve the old build and a database backup. If staging fails, leave production in place. Roll back code and database independently using tested backups.

## Data migration

`python migrate.py` is the additive v1 migration. It creates missing tables and indexes without importing or dropping historical analyses. Do not merge the 46 unowned baseline rows with account data by candidate name. Make a secure copy of the legacy file before replacing any checkout. Git history may still contain that file.

## Continuous integration

[GitHub Actions](.github/workflows/ci.yml) builds the client, exercises SQLite, runs Pytest and Chromium workflows, audits dependencies and runs the PostgreSQL and OCR smoke test in Compose on pushes and pull requests. CI does not deploy the application. Use `python tests/smoke.py` with the local stack running to repeat the container check.

# Deployment

## Local

Follow [README](README.md) for the SQLite setup. `docker compose up --build` starts Gunicorn and PostgreSQL 16 at [localhost:8075](http://127.0.0.1:8075). Only the loopback web port is exposed. Compose uses development cookie settings and a local volume. Override the development password with a URL-safe `POSTGRES_PASSWORD` before creating the volume. Do not reuse local settings for production. Stop with `docker compose down` to keep the database volume.

The multistage Dockerfile installs frontend packages with `npm ci`, compiles TypeScript and Vite, then copies the built frontend into a non-root Python 3.11 runtime. Docker health probes read `PORT`. The process runs the schema initializer before Gunicorn. One worker and four threads limit initial memory use. Scale only after measuring workload and adding shared rate limits.

## Existing production service

[Resume Intelligence on Render](https://resume-intelligence-platform.onrender.com/) follows `main` of `hemanthnelli1/Resume-intelligence-platform`. The native Python service runs `pip install -r requirements.txt` and `python app.py`. On Render the entry point starts Gunicorn on the assigned port with one worker and four threads. The service uses the checked-in `dist/` assets. Rebuild with `npm ci` and `npm run build` after client changes and include the generated assets in the commit. CI rebuilds and compares them. The optional Docker blueprint is separate from this service.

Use a stable randomly generated `SECRET_KEY` of at least 32 characters and `APP_ENV=production`. Store the TLS connection string for the Neon Free PostgreSQL database in `DATABASE_URL` on Render. No credentials belong in Git. The initializer accepts postgres, postgresql and postgresql+psycopg schemes. A missing database URL falls back to temporary SQLite and displays a warning on Render. Treat this warning as a configuration failure. Stop accepting important records until persistent storage is restored.

The free web service can sleep when idle. Neon compute can also suspend when idle or when the monthly allowance runs out. Monitor storage, compute and bandwidth in the provider dashboards. Keep separate protected backups and test restores. Free plans have quotas and their terms may change.

## Release checks

1. Test new changes on an isolated local database with the CI commands below. Preserve the previous revision and back up production data before schema changes.
2. Configure [optional provider settings](AI_INTEGRATION.md) in the host environment. Docker includes pinned English OCR data. The native service fetches and verifies the same file on the first scanned page when `TESSDATA_PREFIX` is absent. Resume contents stay on the server during OCR. MiniLM weights are excluded from the lean deployment.
3. Check the GitHub Actions run and Render deploy after merging to `main`. Render deploys automatically. Check `/health` and ensure `/ready` returns the first 12 characters of the new commit. Run `python tests/smoke.py --render` and `npm run test:render` to exercise document processing and tour the public site with synthetic guest data. Confirm temporary storage is false.
4. Check signup, logout, login, document upload, comparison, account isolation, AI consent, export and deletion. Review JSON logs for failures. Roll back to the last working revision if needed. Restore data independently only when required.

## Data migration

`python migrate.py` is the additive v1 migration. It creates missing tables and indexes without importing or dropping historical analyses. Do not merge the 46 unowned baseline rows with account data by candidate name. Make a secure copy of the legacy file before replacing any checkout. Git history may still contain that file.

## Continuous integration

[GitHub Actions](.github/workflows/ci.yml) builds the client, exercises SQLite, runs Pytest and Chromium workflows, audits dependencies and runs the PostgreSQL and OCR smoke test in Compose on pushes and pull requests. CI does not deploy the application. Use `python tests/smoke.py` with the local stack running to repeat the container check.

## Redesign rollout and rollback

The known-good previous release is `9e2afdc4a6bb98ec5732a267392cd5cdbd6942ed`, also tagged locally as `rollback/pre-redesign-9e2afdc`. The redesign keeps the existing database schema, environment and Render commands. No production records need conversion. Confirm that any optional `SCORE_WEIGHTS` override uses the new five-field schema before rollout. The default production deployment uses the built-in weights.

Run checks on the feature branch, fast-forward the existing main branch only after success and verify the hosted revision. Do not trigger an additional deployment after a commit-triggered rollout. For a code rollback use Render's prior successful release. Keep the database intact and do not reset Git history. For future schema changes, test a database restore separately first.

## Voice and visual release

The previous revision is `82eab90e0f1daf13455a538067ffc291014e3b09`. No schema changes or new credentials are required for the existing Groq service. A compatible browser can use browser speech with either chat provider. HTTPS and user-granted microphone permission are required. Verify transcription quota before demonstrations.

The production start command uses the checked-in compiled client. Development and clean builds use `src/vendor/prepare.mjs` to verify four official free Aceternity UI components. If an upstream digest changes, review the new source before updating it. Do not commit the source cache. A registry outage does not affect the deployed service.

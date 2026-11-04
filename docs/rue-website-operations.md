# Rue website editing

Rue handles public website presentation and content: text, colors, layouts, sections, pages, images and uploaded videos. Billing, authentication, API routes, database migrations, deployment configuration and credentials are outside its editing scope. Existing website functionality must be preserved.

## Release contract

New requests use pipeline version 2. The worker creates a `rue/<request UUID>` branch from the assigned production branch. Changes build there first. Real Chromium sessions capture affected pages at 390×844 and 1440×1000, check loading, runtime errors, overflow, visible media, and reversible navigation/disclosure controls. An independent vision call compares the request and uploaded reference images with screenshot and DOM evidence. A successful build alone cannot publish a request.

Only a passing preview may advance the production Git reference. Concurrent changes cause a conflict, never a force push. The exact production deployment must be ready and the public production URL must pass fresh browser and request checks. Only then does Activity say **Verified live**. Historical releases without evidence say **Previously published**. Browser checks cannot prove arbitrary business workflows or guarantee perfection; failed or inconclusive checks never count as success.

Three preview repair attempts are allowed. Failed live checks restore the previous Git tree only if Rue's commit is still the branch head. A later human edit is never overwritten. Restoration itself must reach a ready production deployment before it is reported as restored. Check TechOps → client → Edit → Rue Website Connection → Recent Rue requests for internal diagnostics and the saved request.

## Durability and limits

`rue_chat_turns` stores conversations privately by client, including uploaded file references and responses. Each submitted turn has a stable UUID to prevent duplicate website jobs after network retries. The chat includes up to 100 recent saved turns (100,000 characters) as working context, with earlier history available through pagination. Selected earlier uploads can be reused. This is persistent conversation history, not unlimited model context.

Requests queue in order for each client. A database lease prevents overlapping workers. `rue-worker-recovery` runs every minute through Supabase Cron and pg_net, using `rue_worker_secret` in Vault to authenticate to `/api/internal/jarvis/recover`. The secret must match `JARVIS_INTERNAL_SECRET` in the production dashboard environment. Leases expire after six minutes, longer than the five-minute worker maximum. Progress checkpoints and evidence live in private Storage buckets. Large staged media is stored separately from JSON checkpoints.

Default bounds: 100 website jobs per client per day, 120 agent steps per editing attempt, 60 changed files, 16 attachments per chat turn, 25 MB per attachment, 12 affected paths per verification. Jobs recover from transient failures up to 20 times and have a 90-minute processing window. These are safeguards, not a promise of unlimited provider capacity. `JARVIS_AUTOMATION_DAILY_LIMIT_PER_CLIENT`, `JARVIS_MAX_AGENT_STEPS` and `JARVIS_MAX_FILES_PER_REQUEST` can raise the respective defaults to 500, 240 and 120. Chat remains usable when the edit queue is busy.

## Required connection

The assigned GitHub repository, production branch and Vercel project must match and both provider tokens must have access. Rue creates an automation bypass for private preview verification without disabling preview protection. Live verification does not use that bypass: the client website must actually be publicly accessible. External or disconnected website platforms cannot be edited through this implementation.

## Verification commands

`node --test tests/rue-website.test.cjs tests/rue-recovery.test.cjs tests/rue-pipeline.test.cjs`

`npx supabase db query --remote=<project-ref> --file tests/rue-db-invariants.sql --yes` checks queue ordering, lease exclusivity, turn idempotency and role privileges inside a rolled-back transaction.

`POST /api/internal/jarvis/health` with the worker bearer secret performs a read-only browser smoke check against the dashboard's public login page and stores private screenshots. It accepts no arbitrary URL. A successful response verifies the hosted browser runtime, not a customer website change. Production deployment acceptance also requires checking the scheduled recovery endpoint and a client browser conversation flow.

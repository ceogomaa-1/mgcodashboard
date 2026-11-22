# Rue website editing and Website Studio

TechOps assigns a site through Clients > Edit > Rue Website Connection. Choose the repository, matching Vercel project, production branch, and public website URL. New-client creation opens this connection page. The client overview shows Access your website and Manual editing. Repository discovery includes authenticated private repositories and pagination; Vercel discovery covers personal and team scopes with pagination and reports inaccessible scopes.

## Deployment

- Apply `20260927000100_rue_website_url.sql`. It adds the website URL and job connection snapshot and prevents duplicate website assignments or multiple active jobs per client. Applied to production project `hncjufossxegrxmqnamz` through its authenticated SQL Editor.
- Provision `20260928000100_rue_worker_storage.sql` in new environments. Its private bucket configuration was applied to production through the Storage admin API. No client storage policies are added. A real authenticated client read-denial check passed.
- Configure `GITHUB_TOKEN`, optional owner filter `GITHUB_ORG`, `VERCEL_API_TOKEN`, and `VERCEL_TEAM_ID`. The current account exposes 36 GitHub repositories and 34 Vercel projects, including the gallery. Production and preview credentials were updated without logging or committing keys.
- Keep `XAI_API_KEY`; chat and the editing agent default to `grok-4.3`. Override with `XAI_JARVIS_MODEL` and `XAI_JARVIS_AGENT_MODEL` only with models available to that API key.
- Configure `JARVIS_INTERNAL_SECRET`. `RUE_WORKER_ORIGIN` defaults to `https://www.mgcodashboard.com`; set it explicitly in isolated environments.
- Deploy from the linked mgcodashboard project. Local environment edits do not update deployed environment variables.

## Rue recovery

The former worker could lose all staged changes on an xAI 429 or its 190-second deadline. It now checkpoints its transcript, staged files, base commit and completion result in the private `rue-worker-state` bucket. Model calls have individual timeouts. Transient provider failures and worker time budgets queue a continuation with bounded backoff that respects Retry-After. The authenticated internal route schedules continuation with `after()`. Activity also recovers queued or expired workers. After eight automatic continuations, the request reports an error with a client-scoped Retry update action. Permanent provider configuration errors are not blindly retried. Chat retries transient failures within a bounded budget too.

Rue binds each job to the client's server-side website assignment. It rejects changed assignments, disabled/frozen accounts, protected infrastructure paths, and stale branch writes. Source/media edits publish in one atomic Git commit. Completed checkpoints and request-marked commits avoid duplicate commits on recovery. Vercel confirmation uses the exact commit SHA; Activity continues confirming long builds.

Rue supports text, colors, CSS, sections/pages, photos and videos. It is still an AI coding agent: it does not run a local build or browser test for every generated client change. Provider outages, ambiguous requests, source conflicts and failed website builds can still require intervention; the UI must report them honestly. Changes remain source-controlled for rollback.

## Website Studio

Clients open Manual editing beside their website link. Studio supports clicking text, links, images, videos and sections; text/color/spacing/corner changes; hiding elements; inserting section/text/button/image/video blocks; reordering inserted blocks; responsive previews; undo/redo; private saved drafts; and explicit publishing.

Automatic adapters support root index.html (Vite/static), Next App Router layouts, and Next custom documents. Other frameworks or monorepo roots need a matching adapter. Websites that prohibit embedding need a header adjustment by TechOps. Studio edits rendered content; it is not a complete source-layout designer or application-logic editor.

The website receives `public/mgco-editor.js` and `public/mgco-content.json`. The runtime applies published content on ordinary visits without editor controls. Selection activates only inside an iframe after a parent-window handshake from the exact dashboard origin. Authenticated server routes derive repository and branch exclusively from the signed-in client's assignment. Original text fingerprints stop outdated patches from silently modifying different elements. Reset invalid patches in Changes and review the latest website before publishing. Rue's prompt accounts for visual-editor overrides when editing the same source content.

Media uploads use client-scoped signed upload URLs, avoiding Vercel request body limits. Private preview URLs expire after an hour and refresh on draft restoration. Referenced media publishes atomically with the document. Studio limits: 25 MB per asset, 40 MB per publish, 20 assets, 300 edited elements. Supported media: PNG, JPEG, WebP, GIF, AVIF, MP4, WebM and MOV. Raw HTML, executable URLs and arbitrary CSS are rejected.

## Validation

Run:

```text
node --test tests/client-controls.test.cjs tests/rue-website.test.cjs tests/rue-recovery.test.cjs tests/website-editor.test.cjs
npx tsc --noEmit --pretty false
npm run build
```

Live checks verified a real Rue edit through the production background worker to exact Git commit `162a52d17fc602e4085e53bf7d2f323824570e89` and Vercel READY. The verification adds only a nonvisual HTML comment. The gallery's existing tour branding and other recent source updates were preserved.

Additional checks: checkpoint resume after simulated 429, no duplicate commit on repeated completion, wrapped missing-storage errors, private draft save/restore, live click-to-edit, signed image upload and preview, public site unchanged by drafts, private-storage denial, cross-client media rejection, trusted-origin activation, DOM insertion and undo preserving nested icons. Test drafts are cleared after validation.

Dashboard release: `mgcodashboard-fz1f0gwga-mohameds-projects-8f276230.vercel.app`, aliased to `https://www.mgcodashboard.com`.

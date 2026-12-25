# M238 shared storage — prepare only

Purpose: the dashboard source stays in one repository; hosting may change without moving active Price Ticket or transaction queues every time. Current production still uses Netlify Blobs. This is **not** an instruction to promote Vercel Hobby for commercial use.

## Free architecture (plan limits to verify at cutover)

One dedicated Cloudflare Worker (private by server-to-server bearer) and a **new isolated D1** database, not the old Price Ticket D1. This is a storage service, not the active Cloudflare dashboard UI. Workers Free has 100,000 requests/day and D1 Free 5 million row reads/day, 100,000 row writes/day and 5 GB account storage; the free quotas are shared within the account. Individual queries and object sizes are bounded. See [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [Worker pricing](https://developers.cloudflare.com/workers/platform/pricing/). No R2, paid plans, auto recharge, or generic SQL API.

- Google Sheets remains the only existing source of sales, SPW, Cut Off, targets, pricelist, roster.
- Preserve Netlify's verified content-addressed Price Ticket bytes, archived flags and ready PDF versions, and all queue days, order IDs/status/revision. Do not reconstruct from previews.
- Writes are conditional; metadata and chunks update transactionally in a single D1 batch. Reads use one join and verify SHA-256. Maximum per object 4 MiB, chunk size 128 KiB (under D1 row limit).
- Server-only token, no browser token or CORS. Separate storage backend from all public app domains. Mandatory 32+ character random token scoped to this gateway. Gate writes explicitly with `M238_SHARED_WRITES=1`. Never expose the bearer, source token, or raw records in a chat/log. Gateway has no deletion/list/general SQL route.
- Do not use this as proof of live migration; all tests are fixture-only until source and target are explicitly verified.

## Rollout gates

1. Keep Netlify live. Do not enable shared storage on any frontend. Do not replace existing Cloudflare backup.
2. Verify Cloudflare Free plan, provision a separate new D1/Worker for gateway only; apply schema to the empty database once. Configure worker binding `M238_SHARED_DB`, secret `M238_GATEWAY_TOKEN`, initially writes disabled. Validate authenticated read with an isolated dummy database/worker; production preview does not inherit tokens. Keep tokens server-only.
3. Audit source with approved short-lived Netlify token (no writes):
   `node --experimental-transform-types scripts/migrate-portable-storage.mjs --audit`.
   Validate file SHA256, manifest shape, queue key/day count and payload limits, report aggregate counts only. Do not turn on target or share tokens with frontend. If the billing limit prevents source access, stop rather than guessing.
4. Schedule an approved brief maintenance window when neither host is writing Price Ticket or queue. Activate gateway writes, copy from the frozen source to isolated target with `--apply --source-frozen`. Script writes create-only, verifies both checksums and source versions, and stops on different destination content. Never clear source or test by editing actual queue. If source changes or an unexpected failure occurs, keep the source primary; reconcile instead of overwriting.
5. Before switching, exercise a **separate fixture** gateway/DB: concurrent create/claim/close, staff visibility, Price Ticket readback and archived/ready files; verify the real migrated read-only counts from the authorized hosting. Confirm Vercel production plan explicitly permits business use within budget. Vercel Hobby is not designed for commercial operations.
6. Activate exactly one hosting, with `M238_STORAGE_MODE=shared`, `M238_SHARED_STORAGE_RELEASE_READY=1`, `M238_SHARED_STORAGE_URL`, `M238_SHARED_STORAGE_TOKEN` in the verified production-only environment. Preview builds must never have production storage keys. Only approved public host names are accepted by queue routes. Old Netlify mode remains the default; shared-mode failure never falls back silently to another writer. Do not keep two active writers on divergent storage configurations.
7. Observe logs and compare data. Secondary frontends should build preview only; if failover is needed, use the same verified shared gateway, never resume the stale Netlify blob writer after a shared writer has stored data. Keep original storage/archive accessible read-only until reconciliation is complete.

No actual D1 instance, gateway secret, production deployment, live records, or hosting billing changes are made by this draft.

# Price Ticket Master Tetap

The 19 original DOCX/PDF repository masters are the permanent catalogue.
The old uploaded catalogue is hidden from the fixed Price Ticket UI. Historical
upload files and archived data remain untouched. The 19 permanent masters and
SPV-controlled master uploads, replacement and version archive remain in the fixed
workspace. Official device pricelist is the only baseline; it and original assets
are not changed by a manual correction.

## Private audit configuration (production only)

Configure `M238_PRICE_TICKET_OVERRIDE_SPREADSHEET_ID` with the ID of a separate,
private spreadsheet. The existing M238 application service account must be an
authorized writer. Never use any publicly shared Master, Upload SPW, or other
existing data sheet. The app does not create sheets, broaden access, or fall back
to any other ID. Tab name: `Price Ticket Overrides`. Grid: 10000 rows, 14 columns.

A1:N1, exact order and spelling:
```
operationId,eventAt,actorNik,actorName,ticketId,fieldId,pricelistRevision,fieldFingerprint,action,officialPrice,beforePrice,afterPrice,reason,entryHash
```

Only SET/RESET events are appended as RAW. No rows are removed or changed.
The revision includes the active official pricelist ID/date/upload marker, exact
template metadata, original DOCX/PDF content digests, and resolved slots.
The field fingerprint additionally binds the slot and previous accepted event.
A stale concurrent event is rejected on replay, duplicate retries are deduplicated
by operation ID, and a malformed audit fails closed for further editing.
After append, the service rereads the audit and latest official revision before
reporting success. A new official revision never reuses an earlier correction;
the old value may be shown as stale to SPV, for explicit reapply/reset.

The authenticated canonical Vercel production host alone may persist corrections,
and only an SPV session can save. Before confirming, the candidate Word and PDF
must both render through the original mapped format-safe renderer. An unsafe
PDF mapping or an unresolved official slot blocks correction/output rather
than fabricating a format or price. Manual override affects only the exact field
and dependent monthly nominal via existing template logic (not the pricelist,
queue, source sheet, or originals). Document print remains Actual Size.

If override storage is unavailable, the verified official baseline remains
available with an explicit storage warning; new manual edits are disabled.
Output versions bind the displayed ticket state, so a stale list never silently
prints a new official revision. Preview uses only synthetic official amounts and
local page state; no live audit read/write or persisted change is performed.

## Multiple capacity correction
The same 14-column audit schema also accepts `BATCH` events (`fieldId=batch`, `fieldFingerprint=whole ticket version`, numeric columns set to sentinel 1, `reason` contains a JSON object with common human reason and exact per-field old/new/official prices and expected fingerprints). The row is appended RAW as one operation. Replay accepts all changes or none if any constituent or ticket version is stale; original SET/RESET rows remain compatible. No individual write happens for a multi-field edit. Both Word and PDF are preflight-rendered before append, then all field operation IDs and active official revision are checked after readback. The UI edits configurations concurrently, previews only changed rows and the original PDF, and allows a single reset while retaining other prices. New revisions never silently carry manual changes forward.

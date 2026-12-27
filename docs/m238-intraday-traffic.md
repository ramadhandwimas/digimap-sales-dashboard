# Daily Sales — intraday Traffic/CVR integration contract

The existing Daily Sales staff photo and mobile Daily Sales card accept an
optional `intradayTraffic` payload. The demo is synthetic and is only used
inside the preview. The application reads only a separately provisioned
private source; this code neither writes SF/Sheets nor logs into SF, and
no production activation is implied by deploying a preview.

A future authorized server-side adapter can return the following **illustrative**
object with the existing daily report:

```json
{
  "mode": "live",
  "spw": {
    "source": "SPW",
    "store": "M238",
    "date": "2026-12-26",
    "asOf": "14:00",
    "verified": true,
    "distinctInvoices": 25
  },
  "sf": {
    "source": "SF",
    "store": "M238",
    "date": "2026-12-26",
    "asOf": "14:00",
    "verified": true,
    "traffic": 320,
    "openingTime": "10:00",
    "intervals": [
      {"from": "10:00", "to": "12:00", "traffic": 110},
      {"from": "12:00", "to": "14:00", "traffic": 210}
    ]
  }
}
```

Requirements before setting a verified flag:

- Dates and as-of times describe the source's actual data window in WIB, not
  the browser's refresh time or file-upload timestamp. SPW sales invoice
  cutoff must be explicit; deduplicate real sale invoices by store/invoice
  using the existing accounting rules, and reconcile with report.total.invoices.
- SF adapter must verify the selected store/date, the visible Dashboard
  "Today through" measurement cutoff, and Statistics detail date. A stale
  detail panel from another selected day is not evidence. Cumulative SF total
  must reconcile to confirmed consecutive two-hour buckets; do not assume a
  partial/future bucket represents two hours or synthesize zero intervals.
- Use the actual measurement opening time, not a guessed 10:00 default.
  Intervals are ordered, non-overlapping, two hours exactly, with no gaps,
  ending at the verified as-of. A non-aligned intraday cutoff can show verified
  SF total, but CVR remains unavailable until a complete aligned snapshot.
- CVR = distinct SPW sales invoices / verified SF visitors × 100. The two
  sources must be the same store/date/as-of, traffic must be positive, all
  intervals must reconcile, and the invoice count must match the current
  report's distinct invoice total.
- Missing or invalid data is represented by null/“—”, not a guessed zero.
  A verified count of zero visitors is shown as zero visitors but CVR is
  unavailable. Source time and reason remain visible.
- Preview mode is rejected when the report is not explicitly synthetic. A
  production integration must return `mode: "live"` only after verified
  authorized reads. Do not insert live values into the demo or any public
  preview response.

The existing Home Daily Achievement and other report templates are unchanged.

## Read-only private adapter and cutoff confirmation

The live adapter is `GET /api/intraday-traffic?date=YYYY-MM-DD`, restricted to
an authenticated session on the canonical Vercel production host. It requires
`M238_SF_SPREADSHEET_ID` to identify a **separate private spreadsheet** shared
only with the authorized read-only service account. It refuses the public
MASTER DATA M238 ID and does not fall back to it. Missing configuration,
permissions, or source data produce an explicitly unavailable result. Preview
requests return an isolated unavailable/demo state and never fetch real sheets;
the existing direct Sales Update preview has synthetic values.

Private worksheet name: `Traffic Intraday SF`. The complete header at A1:K1:
`date, store, start, end, traffic, trafficLY, sourceAsOf, capturedAt, status,
source, sourceWeekEnding`. The producer must verify source row/date/StoreForce
Statistics, daily dashboard measurement cutoff and total against buckets before
writing `complete`. `sourceAsOf` is the actual observed SF measurement cutoff ISO
(with offset), not capture time. `capturedAt` is the UTC capture instant.
Always include a verified 08–10 bucket when present (including confirmed zero);
if omitted, reconcile that window separately before using 10 as opening.
The adapter only returns validated contiguous completed buckets, retains warnings,
rejects ambiguous duplicates, and never invents missing counts. Future,
unfinished, malformed, or wrong-date/store rows do not enter totals.

For sales the adapter reads only current normalized SPW source rows for that date,
applies the existing exchange/voucher rules, deduplicates eligible positive-net
store invoices, and returns aggregate count/value/qty plus an opaque stable hash
of adjusted rows. It never returns raw invoice identifiers or staff details.
No historical Copas fallback and no upload-time-as-cutoff inference.

In the existing mobile Daily Sales Traffic card, choose a completed SF bucket
end matching the **explicitly known SPW report cutoff**, then confirm. A
confirmation is local to the open dashboard session, bound to date, exact
SPW fingerprint, and report totals. No writes occur. On a fresh share-photo
request the adapter re-reads both sources and revalidates the fingerprint and
report totals before drawing CVR. If mismatched or no longer available, CVR
is withheld rather than reused. A suitable SPW report cutoff cannot be guessed
from download/upload/generation timestamps.

The card reports aligned cumulative sales/visitor and gap/remaining two-hour
pace to 22:00, and verified comparable SF traffic LY if every included bucket
has it. Two-hour sales/invoice deltas require two independent compatible
same-day adjacent cutoff confirmations within this same session; reopening the
app does not reconstruct old snapshots. No persistence or extra production
writes are introduced. Cross-slot comparisons are unavailable by default.
The approved clean report format is preserved.

## Weekly Reason / Staff Coverage

`GET /api/weekly-traffic-insights?date=YYYY-MM-DD` has the same canonical
production and session gates. The existing daily master traffic is used for
matching fiscal weekdays (coverage is shown; missing is not zero). Only
complete, reconciled historical SF buckets enter the peak-hour cohort. The
separate private worksheet `Staff Coverage SF` has header A1:I1:
`date, store, start, end, staffHours, scheduledHeadcount, scope, source, capturedAt`.
It contains only aggregate published shift overlaps, gross prior to breaks,
not attendance or actual on-floor availability. `scope` is `all scheduled staff`
and `source` is `StoreForce At-a-Glance`. The SF cohort never mixes with the
fallback SA/DW planned roster. The application does not save staff names from SF.

Out-of-band capture must use the authorized account/session or an official
read-only integration, and must preserve prior snapshots if access expires.
Automatic extraction is not equivalent to permanent automatic sign-in. No user
credentials or private spreadsheet IDs belong in Git or public previews.

### SF Dashboard Daily total
The private SF workbook has an independent `Daily Traffic SF` tab, with columns `date, store, traffic, sourcePeriod, capturedAt, source, provenance, sourceAsOf`. The source is `StoreForce Dashboard Daily`, provenance is `authorized direct source` or `user screenshot`. Record the actual period label and UTC observation timestamp. Fill sourceAsOf only when the measurement cutoff and timezone are independently verified. Never distribute the difference between Daily total and interval subtotal into missing slots. The headline traffic and provisional SPW invoice conversion use Daily when available, with a clearly labelled interval subtotal fallback; peak hour remains limited to completed buckets. Data acquisition requires an authorized StoreForce source; adding this sheet reader does not itself establish a recurring StoreForce sync.

# Daily Sales — intraday Traffic/CVR integration contract

The existing Daily Sales staff photo and mobile Daily Sales card accept an
optional `intradayTraffic` payload. The demo is synthetic and is only used
inside the preview; this patch does not connect SF, write Sheets, or add a
production sync job.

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

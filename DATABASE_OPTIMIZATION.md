# Database optimization — 17 November 2026

## Financial baseline
- Project recording window: 4 November 00:00 UTC–17 November 02:41 UTC; recording may lag runtime and the final date is partial.
- Requested credits: Build 17.343; Run 0.19549612 (database 0.1677, functions 0.00253, network 0.02524112, realtime 0.000025). These are not measured cash payments or deductions.
- Recorded compute: Small, 1 instance-hour. Functions: 253 invocations. Network: 0.053536346 GB uncached + 0.007665093 GB cached. Database storage usage quantity was not returned.
- Current quote: Small 0.1677 credits/active hour; Micro 0.1032. Do not recommend resizing from the quiet snapshot: sustained CPU/peak memory and concurrency remain unmeasured.

## Measured bottleneck and applied fix
- Statement statistics reset: 22 August 2026 14:24 UTC; call counts are cumulative, not today's traffic or CPU time.
- The two largest statements read latest wa_outbox rows by created_at and related_order_id. They total about 1.042 billion ms elapsed query time and over 21 million calls, scanning about 135,897 rows each time without appropriate indexes.
- Applied two B-tree indexes: created_at DESC; (related_order_id, created_at DESC). No records, permissions, retry timing, or payment behavior changed. Index storage added about 8.2 MiB.
- Same bounded probe for latest recent rows: 46.285 ms / 11,889 shared blocks before → 0.125 ms / 13 shared blocks after.
- Same per-order probe, including a latest-order lookup: 44.825 ms / 12,144 shared blocks before → warm 3.165 ms / 262 shared blocks after (first post-change sample 6.725 ms). The remaining 3 ms is mostly the diagnostic order lookup, not the indexed WhatsApp history lookup.
- Materialized full-scan comparison returns equal IDs for both recent and per-order results. Sent-status sibling query also uses the order index.

## Remaining cost drivers and boundaries
- Payment logs at 02:35 and 02:40 UTC show 105 orders/run, including 100 paid-unsent. Five-minute cadence is preserved; backlog/retry policy is not changed without explicit agreement.
- auto_live_sync runs every minute and mutates real live status around schedule boundaries; changing freshness needs a user decision. Reservation expiry runs every five minutes; token maintenance hourly. Job history was not retrieved; handler logs establish only the observed payment runs.
- Largest public relations: token_deliveries about 243 MiB, wa_outbox about 99 MiB before indexing. No deletion/retention changes or reserved-schema changes were made. Deleting rows would not prove allocated-storage savings.
- Health before/after: memory 61%, disk 12%, connections 27 then 35 of 90, no recent exhaustion alerts. Rollback counter rose by two during diagnostics, not evidence of sustained failure.
- Actual credit reduction is unmeasured: faster queries do not lower the Small hourly rate. Compare recorded instance-hours, equivalent traffic, and query deltas over representative live sessions after billing ingestion.

## Verification
- Two indexes confirmed installed and used by execution plans.
- Identical result IDs confirmed for both optimized access paths; payment/Telegram tests passed.
- No real payment or WhatsApp delivery was triggered for benchmarking; end-to-end external delivery is unverified by this optimization.
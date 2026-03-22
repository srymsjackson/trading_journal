# CSV Import Audit

## Goal

Harden the importer so ambiguous broker exports fail visibly instead of producing believable but wrong trades.

## High-risk issues found and fixed

1. Header alias matching looked broader than it was.
   Required aliases were compared after header normalization, but alias strings were not normalized the same way.
   Fix: normalize alias lookup in the validator.

2. Status handling was too permissive.
   Unknown status values could be treated like executed fills.
   Fix: introduce explicit execution states. Only `filled`, `partial-fill`, and intentionally `assumed-filled` rows are reconstructable.

3. Malformed trade rows could be downgraded into fee rows.
   A row with side, quantity, and fee but malformed price could be misclassified as a fee row and disappear from trade validation.
   Fix: classify anything that still looks like an order as a trade row first, so invalid price/quantity issues stay visible.

4. Duplicate detection was too aggressive for repeated same-economics trades.
   Exact same date/symbol/side/entry/exit/qty could be a legitimate repeated scalp.
   Fix: exact matches are only auto-blocked when the existing trade is already an imported trade. Manual or tolerance-based matches are now warnings, not silent skips.

5. Save-time duplicate logic could suppress legitimate repeated trades in the same batch.
   The original batch fingerprint set would skip repeated same-economics trades selected together.
   Fix: remove same-batch fingerprint skipping. Save-time duplicate prevention now rechecks only against existing imported trades.

6. Reconstruction was not inspectable enough.
   Preview showed raw row numbers but not how fills were paired.
   Fix: each preview trade now exposes explanations, source rows, and confidence rationale.

## Adversarial scenarios covered

- CSV header variation and optional-column absence
- blank trailing columns
- duplicate raw rows in the uploaded file
- commas inside descriptions
- malformed numeric values
- missing or blank status values
- cancelled and pending orders
- deposits, withdrawals, and fee-only rows
- simple long and short trades
- scale-ins
- partial exits
- scale-in plus partial exit
- reversal in one fill
- interleaved symbols
- repeated same-price scalps
- leftover open positions at file end
- exact re-import of prior imported trades
- near-match against manual journal trades
- symbol normalization for continuous and contract-style inputs

## What is trusted now

- Unsupported or malformed rows are surfaced instead of being silently reconstructed.
- Unfilled orders are ignored with explicit warnings.
- Duplicate raw rows inside a file are excluded from reconstruction.
- Exact re-import of a prior imported trade is blocked at preview and save time.
- Manual near-matches are shown as possible duplicates instead of being silently skipped.
- Reconstruction confidence is now tied to specific events like scale-ins, scale-outs, reversal splits, carried fees, and missing timestamp precision.
- Preview now includes raw rows and pairing explanations for manual audit.

## Current limits

- The importer still supports one normalized order-history family, not broker-specific schemas.
- Blank status cells are treated conservatively as unknown when a status column exists. Users must verify these rows manually.
- Fee rows without a symbol are not automatically attributed to a nearby position; they surface as unmapped fee warnings.
- The trade schema still stores only `trade_date`, not separate entry/exit timestamps, so duplicate assessment against manual trades cannot be perfect. It is intentionally conservative.
- Unsupported symbols are rejected unless the instrument metadata is added to the journal.
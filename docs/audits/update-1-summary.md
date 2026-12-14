# Update 1 — election data accuracy audit

Prepared December 13, 2026. **Review only: no production deployment or branch update.**

## Scope and limits

This is an exhaustive internal arithmetic/classification scan of the shipped result families, plus targeted independent primary-source checks. It is **not independent certification of every stored tally**. Arithmetic agreement does not establish correct source transcription, reporting round, candidate identity, or historical boundary comparability.

The scan covers:

| Stored record family | Records checked |
|---|---:|
| Congressional contest/round records | 6,517 |
| Governor contests | 276 |
| Congressional/governor county-contest records | 92,728 |
| Itemized candidate county records within those records | 62,824 |
| Combined regular-House county records | 34,086 |
| Presidential statewide/local records, 1928–2024 | 76,043 |
| State legislative race records | 64,618 |
| State legislative candidate records | 119,420 |
| Dated chamber snapshots | 1,218 |
| Washington district-map pilot races | 132 |
| 2026 snapshot contests / local records | 506 / 4,597 |

These are overlapping representations, not a count of unique elections or independently verified records. The scanner also inventories 116 special contests, 20 explicitly labeled rounds, 71 contests whose two leading rows have the same party code, and three stored first-choice/final ranked-choice pairs.

## Confirmed source corrections

### New York Senate, 2016

The raw archive includes **400,943 blank votes** and **3,474 void votes** as candidates, producing an incorrect candidate-vote denominator of 7,800,725. The archive also has small candidate-tally differences from the FEC publication.

FEC *Federal Elections 2016*, printed page 81 / PDF page 86:

| Candidate/category | Raw archive | Prepared statewide tally |
|---|---:|---:|
| Charles E. Schumer | 5,221,949 | 5,221,945 |
| Wendy Long | 2,009,353 | 2,009,355 |
| Robin Laverne Wilson | 113,413 | 113,413 |
| Alex Merced | 48,121 | 48,120 |
| Scattered write-ins | 3,472 | 3,472 |
| Blank votes | Included as candidate | Separate ballot accounting |
| Void votes | Included as candidate | Separate ballot accounting |
| Candidate-vote denominator | 7,800,725 | **7,396,305** |
| Schumer share | 66.94% | **70.60%** |
| Leading-candidate margin | 41.18 pp | **43.44 pp** |

The prepared denominator retains valid scattered write-ins. Fusion ballot lines remain combined by candidate. Existing county votes are not rescaled to the statewide revision; their own source and reconciliation warning remain visible.

Source: https://www.fec.gov/resources/cms-content/documents/federalelections2016.pdf#page=86
The downloaded publication's SHA-256 and transcribed check values are recorded in `scripts/data/accuracy/source-checks.json`.

### Maine House District 2, 2018

The archive pairs Golden 139,231 and Poliquin 136,326 with a total of 281,371—a 5,814-vote discrepancy. Maine's Secretary of State records the final official ranked-choice tally as **Golden 142,440; Poliquin 138,931**, which sums to **281,371 continuing ballots**. The prepared patch uses those figures and explicitly labels the final ranked-choice round. No county values or exhausted-ballot totals are invented.

Source: Maine Secretary of State ranked-choice timeline, December 14, 2018 entry, PDF page 14:
https://www1.maine.gov/sos/sites/maine.gov.sos/files/content/assets/RCVpowerpointtimeline.UpdateOCT2020.pdf#page=14

## Archive-wide safeguards prepared

- **115 standalone blank/void/spoiled category rows** are separated from candidates. Category matching is exact: names such as Eric Blankenburg and Wendell Blankenship remain real candidates.
- **247 mixed blank/scattering rows** are preserved as separate unresolved ballot accounting. Their valid-write-in portion cannot be reconstructed. Affected statewide percentages and margins are withheld; known candidate votes remain available.
- These categories affect **343 contest records**, with some records containing multiple category rows. Raw `public/data` files remain unchanged; the reproducible offline normalization writes corrected `dist/data` assets during the build.
- Candidate order is sorted by votes; leading names do not change. Margins require two actual itemized candidates. An aggregate write-in bucket is not treated as a single known opponent. Unavailable or unopposed tallies do not generate a competitive 100-point margin.
- **759 legislative candidate source percentages in 633 contests** fail reconciliation against the itemized candidate sum by more than 0.11 percentage points. That does not prove the source percentage is wrong: incomplete candidate lists or different ballot denominators can explain it. The patch retains `sourceShare`, keeps votes/elected flags, withholds displayed shares/margins, and displays a verification note.
- Ranked-choice server-rendered statewide tables use the stored final candidates and continuing-ballot total. First-choice county summaries say *led*, rather than declaring a final win. First-choice and final totals are never summed.
- Senate county swing summaries require matching regular-election cycle/term and round metadata. Special elections and first rounds do not get an ordinary regular-election swing claim. Both major-party tallies must be positive.
- House county swing claims are withheld until district-boundary/partial-county equivalence is verified. County history links and tables remain available.
- **2024 New York presidential county data contain only Republican and Democratic totals.** The patch labels that limited vote basis and blocks all-vote historical swing claims for those county records. Statewide all-candidate totals are unchanged.
- Methodology and the pending public corrections-log entry explain these rules in static HTML. URLs and routing behavior are retained. No design overhaul or new visitor API calls are added.

## Unresolved findings — not silently “corrected”

| Finding | Scope | Prepared handling |
|---|---:|---|
| County/state party sums differ | 1,345 congressional/governor contests | Source values retained; visible reconciliation warning |
| Presidential county/state sums differ | 521 state-years | Detailed review inventory; no proportional rescaling |
| Mixed blank/scattered-write-in rows | 247 contests | Shares/margins withheld; separate accounting |
| Legislative source-share discrepancies | 759 candidate rows / 633 contests | Source shares preserved, displayed shares withheld |
| Source total exceeds itemized candidates | 3 contests | Preserve 1 vote in CT House 2012 CD3, 1 vote in CT House 2016 CD1, and 3 votes in MN Senate 2002 as unallocated; no invented candidate assignment |
| Legislative candidates without supplied votes | 4,551 | Keep unavailable values; do not turn them into zero |
| NY 2024 presidential county third-party coverage | 62 county rows | Explicit two-party-only note; no fabricated missing votes |

County/state discrepancies can reflect incomplete coverage, independent sources, first-choice versus final rounds, missing write-ins, or transcription errors. They are review flags, not proof that every mismatching row is wrong. For example, NY 2016 Ontario and Montgomery have identical stored county totals; that remains a source-verification lead, not a basis for an invented correction.

Existing Georgia runoff/first-round records and regular/special contests are kept separate. Same-party candidates retain their identities and use candidate-level margins. The 2026 snapshot remains dated; this audit does not assert that its race calls or reporting percentages are current after the snapshot date. A separate live-source refresh would need verification, especially for Louisiana's December 12 runoffs.

Historical reporting-area names/codes are checked, but unchanged names do not prove unchanged boundaries. Older sources, omitted odd-year contests, ranked-choice jurisdictions without round metadata, county shapes, and original source transcription still need further research. This patch deliberately narrows unsupported claims rather than claiming those gaps are solved.

## Verification and approval boundary

- Production build completes and regenerates the readable archive routes and county histories.
- **44 automated tests pass**, including new FEC/RCV, mixed-ballot, same-party, unknown-denominator, comparison, and source-preservation regressions.
- The full arithmetic audit runs automatically during every build and fails on invalid numbers, candidate sums exceeding totals, new unexplained total gaps, ranked-choice arithmetic errors, county candidate/group mismatches, invalid reporting percentages and duplicate contest IDs.
- Known unresolved source differences are reported, not falsely passed off as source-certified results.
- `git diff --check` passes.
- No live-browser visual verification is claimed for this unpublished patch. It preserves map/animation code and tests server-rendered outputs and existing routing. Desktop/mobile live smoke testing remains a publication follow-up if approved.

**Approval is required before attaching this patch to a deployment branch, publishing it, or beginning Update 2.**

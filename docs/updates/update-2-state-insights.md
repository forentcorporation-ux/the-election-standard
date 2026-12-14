# Update 2 — State election insights (prepared for approval)

This patch adds an Election Insights section immediately below the existing map/results frame and above the reporting-area list. It preserves the map controls, URLs, election data, animations and dark theme. Publication requires the owner's approval; this review commit is not attached to a deployment branch.

## What is included

- Percentage-point and raw-vote winner/runner-up margins.
- Democratic–Republican two-party political swing against the latest comparable archived contest.
- Closest D–R county/equivalent; largest Democratic and Republican two-party shifts; matched county flips.
- Five largest positive county contributions to the statewide winner's raw-vote margin, explicitly noting that opposing county margins offset gains.
- Candidate shares of usable counties won, retaining ties in the denominator.
- Competitiveness rank among comparable available archive contests, plus a compact historical margin chart.
- Absolute and percentage changes in recorded votes; these are not voter turnout rates.
- Crawlable county anchors that also select the corresponding county in the interactive map on ordinary clicks. Modified clicks preserve ordinary browser navigation.
- Expandable charts and coverage notes, visible coverage guidance, keyboard focus styles, responsive card layouts, and reduced-motion support.

All calculations run during the build. The Worker embeds precomputed HTML in the initial state response so search engines and visitors without JavaScript can read it. The map client loads the same static fragment when filters change. No new external API or live calculation is added. One static fragment read is added to applicable state-route responses; national, county and House routes do not perform it. Existing routing and 404 behavior are unchanged.

## Coverage in this build

| Archive office | Supported contest fragments |
| --- | ---: |
| Presidential | 1,246 |
| U.S. Senate | 1,637 |
| Governor | 275 |
| Total | 3,158 |

These are generated contest fragments, including explicit race selections, not a claim that every possible election has verified data. Individual metrics are independently withheld when unsupported.

| Metric | Supported fragments |
| --- | ---: |
| Winning margin | 3,158 |
| Statewide political swing | 2,713 |
| Recorded-vote change | 2,853 |
| Historical competitiveness rank | 2,844 |
| Closest D–R county/equivalent | 1,551 |
| Largest Democratic county shift | 902 |
| Largest Republican county shift | 962 |
| County flip comparison (including zero flips) | 1,161 |
| Candidate county contributions | 1,535 |
| Candidate county-win shares | 1,117 |

The final output contains 8,097 static files. No election source archive is edited by this update.

## Accuracy safeguards and limits

1. Winning margins require a final contest, two named opponents, a positive reconciled denominator, and unequal votes. Grouped write-ins/other categories cannot become a named winner or runner-up. Uncontested and tied contests receive no manufactured winning margin.
2. Winning margins use the candidate-vote denominator; political swing and county lead changes use the explicitly labeled D–R two-party denominator. Existing map all-candidate margin summaries retain their existing definition. Different denominators can produce different numerical shifts.
3. Regular Senate comparisons follow the same comparable cycle/term and round metadata from Update 1. Specials, first rounds, disputed races and RCV rounds are not silently substituted as comparable regular finals. RCV final results can support a standalone winning margin, while incompatible first-choice counties cannot support final-round contributions.
4. County D–R statistics require statewide reconciliation of both major-party totals, positive opposing tallies, and usable named candidates. Counties in which the grouped other vote meets or exceeds the leading major-party total are excluded from D–R county-lead claims.
5. County contributions require both leading named candidates' county sums to match their statewide tallies exactly. Vote totals are never rescaled or estimated.
6. Candidate county-win percentages require full county/state reconciliation and usable itemized local winners. Their denominator is explicitly the usable reporting areas, not an unverified claim of all geographic counties.
7. Matching county codes and names does not independently establish unchanged historical boundaries. This limitation is disclosed. Renamed or unmatched units are excluded from county changes.
8. House aggregates are intentionally excluded: statewide sums combine separate district contests, and this archive does not establish candidate-level or boundary comparability for these insights. The separate dated 2026 results provider is also not silently mixed into the historical archive.
9. The 1960 Alabama presidential elector aggregate remains excluded from candidate insights. New York 2024's flagged two-party-only county basis cannot produce county shifts, closest-county claims or county-win shares.
10. Historical ranks cover the available comparable archive only, not all elections ever held. Missing county coverage does not block independently usable statewide swing.

## Validation

- Full Python build passed: 163,411 readable routes, 159,189 county summaries/histories, 3,158 insight fragments and 16 articles. Existing HTML, policy, sitemap and reference validation passed.
- `npm test`: **53 passed, 0 failed** (44 existing plus 9 insight tests).
- New tests cover denominators, swing direction, tied closest counties, net contributions, county-win denominator, comparable Senate cycles, partial data, renamed areas, ties, absent opposition, same-party and minor-party contests, incompatible rounds, escaping, crawlable links, initial Worker HTML and slow-response/filter-change races.
- `git diff --check` passed.
- Unpublished desktop browser QA: map still renders, insight cards display below it, expandable contribution chart shows reconciled values, Pacific County link selects the county in the existing map, and no horizontal document overflow was observed at the tested desktop width.
- Responsive two-column/single-column styles and reduced-motion rules are included. A separate physical-phone/alternate mobile-viewport browser test was not available in this session; mobile device QA is not represented as completed.

## Example: Washington presidential, 2024

Harris's winning margin is 18.22 percentage points / 714,926 votes. The comparable D–R two-party swing is 0.92 points toward Republicans since 2020. Recorded votes declined by 163,388 (4.0%). Pacific County is the closest D–R county by the two-party measure (1.34 points). King County contributes +580,413 Harris-minus-Trump votes. Candidate county-win shares are omitted here because the full county tally does not reconcile, although the two major candidates' county sums do reconcile.

## Publishing

Review the commit diff and approve Update 2 before attaching this patch to a branch or merging into main. The repository's Cloudflare automation can deploy branch changes. After approval, the patch needs a normal build/redeploy; no DNS change is required. No Update 3 work is included.

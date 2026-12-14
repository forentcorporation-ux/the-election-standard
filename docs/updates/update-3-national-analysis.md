# Update 3 — National election analysis (prepared for approval)

This patch adds a compact, data-driven Election Analysis section below the existing national map/results frame and above the results table. It preserves the dark theme, map priority, existing URLs, map filters, search, zoom, office switches and animations. It contains no deployment instruction; attach to a deployment branch only after the owner's approval.

## Scope

| Office | National archive pages |
| --- | ---: |
| Presidential | 25 |
| U.S. Senate | 50 |
| U.S. House | 11 |
| Governor | 22 |
| Total | 108 |

Every available national office/year archive route receives an office-specific overview, usable statistical cards and the applicable comparison panels. These are the historical `/presidential`, `/senate`, `/house` and `/governor` archive routes. The separate dated 2026 `/midterms` provider snapshot is not silently mixed into the historical series or relabeled final.

## Features and calculations

- **Unique overviews:** facts selected from that office/year's recorded outcome, closest audited contest, comparable winning-party changes, largest nonzero two-party shift, and independently sourced chamber or presidential control. These paragraphs do not infer causes or invent claims of historical firsts.
- **Closest races:** winner minus leading named opponent in raw votes and percentage points, using a reconciled final candidate-vote total. Ties, grouped other/write-in opponents, unopposed/zero-opponent records, unresolved ballots and disputed contests cannot manufacture a competitive margin.
- **Party changes:** previous comparable regular election winner versus current winner, with state/district links and comparison years. These describe election winners, not necessarily the party of the incumbent immediately before election day.
- **Partisan shifts:** `(D − R) / (D + R)` difference, requiring one named candidate and positive votes for each major party in both elections. Same-party contests can be ranked as close without inventing a D–R swing. Zero changes are not described as movement toward a party.
- **Recorded-vote changes:** current minus prior candidate votes across the same usable matched contests. Baseline years and coverage are shown. The result is neither a turnout rate nor a count of unique people.
- **Congressional control:** official House Historian context for the following Congress, including its exceptions. This is separate from wins among races on the ballot. Senate independents are not assigned a caucus based only on a party label.
- **Governorship changes:** party wins in audited contested governorships and election-to-election gains among matched states. These are explicitly not a complete census of all 50 incumbent governors; party switches and appointments are not inferred.
- **Presidential tipping points:** supported for 2020 and 2024 using year-specific National Archives electoral awards. Maine/Nebraska district margins are missing, so a tipping state is shown only if every placement of their awarded winner electors leaves the same majority-crossing state. This is descriptive ordering, not a counterfactual uniform-swing forecast. Other years do not borrow modern electoral allocations.
- **Historical charts:** compact bars with actual vote totals, office-appropriate cycle spacing, coverage counts and links to each national election. Coverage differences and continuing-ballot denominators are disclosed.
- **Direct links:** state names and House district labels are real crawlable anchors. Ordinary clicks reuse the existing map selection; modified clicks keep normal browser behavior. District links include the exact race selection.
- **Special elections:** usable final special results appear in a separate expandable panel; their votes never get added to regular-election totals or regular-cycle party-change counts.

## Comparability safeguards

Presidential state comparisons use the immediately preceding four-year cycle. Senate comparisons require the same state, regular seat class, six-year interval and tabulation round. Governor comparisons require the preceding regular cycle: two years in New Hampshire/Vermont, four years elsewhere. Missing, unresolved or incompatible preceding contests are not bypassed to obtain a more convenient older comparison.

Multi-district House comparisons currently have independent boundary support for the 2022–2024 interval, excluding Alabama, Georgia, Louisiana, New York and North Carolina, which changed plans. Older multi-district comparisons remain withheld. Stable statewide single-member at-large seats can be matched when both elections cover the entire state. Redistricting is not inferred from matching district numbers or visually similar map paths.

Candidate vote denominators must reconcile exactly with nonnegative itemized votes. Runoff and RCV final tabulations each contribute at most one decisive round. Preliminary rounds, specials and disputed outcomes remain separate. The underlying archive can still contain transcription or historical completeness issues; arithmetic reconciliation does not independently certify every source return.

## Calendar and classification cases

- Georgia's January 2021 runoffs have a standalone archive page. Its overview identifies the 2020 election-cycle context, its congressional control uses the 117th Congress, and the regular and special contests remain separate. The 2020 page retains its archive's incomplete/preliminary Georgia coverage and makes the January-runoff control limitation explicit rather than adding both years' votes together.
- Oregon's 2016 governor contest filled the remaining two years of an unexpired term. The raw archive flags it as regular; the new national analysis has a documented source-backed classification override and excludes it from regular-cycle totals. Raw source vote files and existing state UI are not modified by this patch.
- Alabama's 1960 Kennedy/unpledged-elector aggregate cannot produce a candidate-specific national popular margin or a party comparison for that state. Recorded ballot totals remain available.
- Transitions between two labels within the grouped other/independent category are not classified as party flips.

## Example 2024 coverage

| Office | Usable / stored regular contests | Comparable vote pairs | Measured winning-party changes |
| --- | ---: | ---: | ---: |
| Presidential | 51 / 51 | 51 | 6 |
| Senate | 33 / 33 | 33 | 4 |
| House | 433 / 435 | 365 | 9 |
| Governor | 11 / 11 | 11 | 0 |

House changes are limited to verified comparable coverage; the nine shown are not represented as all district flips nationwide. Congressional control is independently sourced rather than inferred from that partial count. Presidential tipping points are Pennsylvania for 2024 and Wisconsin for 2020 under the documented ordering definition.

## Sources added

All source metadata is stored under `scripts/data/national/`, checked December 13, 2026. No new external request is performed during a visitor's page load or during an ordinary build.

- [House Historian — Party Government Since 1857](https://history.house.gov/Institution/Presidents-Coinciding/Party-Government/): chamber control and following-term presidential party, including its footnoted changes in control.
- [Census Bureau — 119th congressional district boundaries](https://www.census.gov/programs-surveys/decennial-census/about/rdo/congressional-districts.119th_Congress.html): unchanged 2022–2024 boundaries outside the five identified states.
- [National Archives — 2024 Electoral College](https://www.archives.gov/electoral-college/2024) and [2020 Electoral College](https://www.archives.gov/electoral-college/2020): complete year-specific state awards, totals and majority threshold.
- [Oregon Secretary of State — Governor term clarification](https://apps.oregon.gov/oregon-newsroom/OR/SOS/Posts/Post/constitutional-eight-year-term-limit-for-governor-42500): the 2016 unexpired-term election and next full-term cycle.

Existing vote data retains the site's existing source register and Update 1 denominator safeguards. No new vote tally or outcome is fabricated.

## Delivery and performance

The build generates 108 compact analysis fragments plus a coverage manifest. The Worker inserts the fragment into each national response as static HTML; search engines do not need JavaScript to read the overview, values, links or charts. Map filters fetch the same precomputed fragment from static assets and cache it in the client. All analysis runs offline; each national request adds one internal static-fragment read, with no external API or visitor-time statistics calculation. State and county routing and real 404 behavior remain unchanged.

The compiled output contains 8,209 static files. The temporary phone-width QA harness was removed from the output before completion.

## Validation

- Complete Python build and existing HTML/reference/policy/sitemap checks passed.
- All **68 automated tests passed**, including smoke tests for all 108 national archive routes.
- New tests cover denominators, raw-vote changes, same-party and zero-opponent contests, specials, six-year Senate cycles, missing/incompatible prior rounds, House boundary exclusions, governor schedules, independent control sourcing, electoral/popular winner differences, ambiguous tipping points, escaping, crawlable HTML, stale asynchronous responses, every generated national page, and the January 2021 runoff context.
- `git diff --check` passed.
- Desktop browser QA checked the overview/cards, historical chart expansion, 2024→2020 year switching, presidential state drilldown, Federal office switching, Senate context and Governor 2025 context. No horizontal document overflow was observed at the tested desktop width.
- Browser QA used real 390px and 320px subdocument viewports in a temporary local harness. Cards reflowed to two columns at 390px and one at 320px; the historical chart fit without section overflow. Selecting CA-13 opened California District 13 and its correct candidate result in the existing map, hiding the national analysis. This tests responsive browser layouts, not a physical iPhone's native controls.
- Reduced-motion rules and existing map animations remain in place. No production deployment or deployment branch is created for this review.

## Publishing

Approve Update 3 before attaching the review commit to a deployment branch or merging it into main. A normal Cloudflare build/redeploy is required; no DNS change is needed. Update 4 has not been started.

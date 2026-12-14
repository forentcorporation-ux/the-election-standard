# Update 5 content quality remediation

The starting point was the public [content quality audit](https://theelectionstandard.com/data/audit/content-quality.json) generated before these changes. It covered 163,411 distinct archive routes and checked candidate or party rows on 162,916 of them. The audit is a catalog and data check. A separate check fetched representative production URLs and rendered the affected routes with the local Worker.

## Results

| Finding | Production baseline | Remediation |
|---|---:|---|
| Exact repeated URL in the canonical catalog or sitemap | 0 | The same 163,411 catalog routes are retained. |
| Virginia short names claimed by two reporting areas | 19 | Exact paths take precedence on both the server and client. Both areas stay available. |
| House county pages whose catalog entry could not be rendered | 387 | The Worker now uses positive county party totals from the existing House county archive when contest-specific returns are absent. |
| Party-only county pages | 31,750 | Still legitimate. The 387 restored pages now join this group. Party bucket totals stay labeled and linked to their source methodology. |
| No reported general-election vote total | 5 | Added official source notes about how the election was decided. Primary vote counts stay separate from the general election. |
| Single-row results | 49 | Preserved. The summary explains when opposition totals are absent and avoids calculating an opponent or margin. |
| Blank candidate names or empty raw candidate tables | 0 flagged | The renderer now gives a coverage message when there are no result rows. |
| Unavailable candidate vote amounts | 43 rows on 26 pages | The original audit called these invalid. They are null source amounts. Labels remain visible, and incomplete candidate rows are handled without inferring missing votes. |

## URL classification and fixes

| URL requested | Result after remediation | Why |
|---|---|---|
| `/elections/` | 301 to `/elections` | Trailing-slash duplicate of the archive landing page. |
| `/senate/2022/georgia?race=0r` | 301 to `/senate/2022/georgia` | The explicit runoff is also the default contest. |
| `/senate.html?year=2022&state=13&race=0r&mode=volume` | One 301 to `/senate/2022/georgia?mode=volume` | A legacy URL, redundant selectors and the default race normalize together. The view preference survives. |
| `/senate/2022/georgia?race=0` | 200, self-canonical | The first round has different candidates and totals from the runoff. |
| `/house/2024/washington?race=8` | 200, self-canonical | The district contest differs from the combined statewide district view. |
| `/president.html?year=2004&state=51&area=51059` | One 301 to `/presidential/2004/virginia/fairfax-county` | Full reporting-area identifier disambiguates the county. |
| `/presidential/2004/virginia/fairfax` | 200, self-canonical | Existing exact slug for the independent city. |
| `/presidential/2024/wyoming/washakie-county?mode=volume` | 200, canonical without `mode` | Display preference leaves the underlying results unchanged. |

The generated `dist/data/audit/election-alias-redirects.json` contains 156,875 exact redirects, including short-name and default Senate and governor contest alias pairs plus the archive slash duplicate. The full audit lists each contested short name and both canonical destinations. Legacy query URLs can have arbitrarily ordered parameters and optional view settings. The table shows representative combinations rather than treating each parameter permutation as a separate page.

### All 19 Virginia overlaps

| Years | Short path under `/presidential/{year}/virginia/` | Separate county URL |
|---|---|---|
| 2004, 2008, 2012 | `bedford` | `bedford-county` |
| 2004, 2008, 2012, 2016 | `fairfax` | `fairfax-county` |
| 2004, 2008, 2012, 2016 | `franklin` | `franklin-county` |
| 2004, 2008, 2012, 2016 | `richmond` | `richmond-county` |
| 2004, 2008, 2012, 2016 | `roanoke` | `roanoke-county` |

## Restored House county results

| Affected route families | URLs | Example |
|---|---:|---|
| North Dakota, 2004, 2006, 2008, 2010, 2012 and 2014 | 318 | `/house/2004/north-dakota/adams-county` |
| South Dakota, 2014 | 66 | `/house/2014/south-dakota/aurora-county` |
| Delaware, 2018 | 3 | `/house/2018/delaware/kent-county` |

The rebuilt JSON lists the 387 exact paths under `recovered_grouped_house_county`. The old Worker stopped after checking the statewide contest's county rows, even when its independent county archive contained the requested location. The restored pages show actual party buckets and local totals. An itemized candidate row appears only when the county contest source supplies enough information to identify that candidate.

## Election summary changes

- Replaced the generic archive introduction for national nonpresidential pages with the count and examples of areas covered. State results and national presidential results now use source vote totals and margins where comparable.
- Added the reported raw-vote gap and, where the archive establishes a comparable basis, the county's partisan margin relative to its state. The vote share, historical swing and rank remain grounded in the archive.
- Distinguished popular-vote leaders from Electoral College winners. On `/presidential/2000`, the summary describes Al Gore as the popular-vote leader.
- Distinguish first rounds and limited vote bases from final results. Unavailable shares, single-row records, tied results, and grouped returns each use wording appropriate to the source.
- Added official outcome notes close to the results for `/senate/1966/arkansas` and Louisiana's `/senate/1978/louisiana`, `/senate/1984/louisiana`, `/senate/1990/louisiana`, and `/senate/1992/louisiana`. The sources are linked on those pages.

### Pages with unavailable candidate vote amounts

The following default result pages still include at least one candidate whose vote amount is absent. The original record is retained. Review the relevant district, year and round in an official source before replacing any null value.

- `/house/2004/arkansas`
- `/house/2004/florida`
- `/house/2004/louisiana`
- `/house/2006/florida`
- `/house/2008/arkansas`
- `/house/2008/florida`
- `/house/2008/louisiana`
- `/house/2010/florida`
- `/house/2010/louisiana`
- `/house/2010/oklahoma`
- `/house/2012/florida`
- `/house/2014/florida`
- `/house/2014/oklahoma`
- `/house/2016/florida`
- `/house/2016/oklahoma`
- `/house/2018/florida`
- `/house/2020/florida`
- `/house/2022/florida`
- `/house/2022/louisiana`
- `/house/2024/florida`
- `/house/2024/oklahoma`
- `/senate/1966/arkansas`
- `/senate/1978/louisiana`
- `/senate/1984/louisiana`
- `/senate/1990/louisiana`
- `/senate/1992/louisiana`

## Verification scope

The catalog audit checks exact duplicates and sitemap membership across the full generated archive. Worker validation and automated tests check actual delivery for restored routes and representative canonical, duplicate, round and coverage cases. The local Worker served results for all 387 restored URLs and 38 Virginia city and county URLs. It also served all 26 pages with unavailable vote amounts. These checks establish how the proposed build responds. Search Console indexing and traffic after deployment require separate observation.

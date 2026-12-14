# The Election Standard technical SEO audit

## Before and after

The production baseline was checked after Update 5 had gone live. The after column records the proposed release using the generated production build and the local Worker.

| Check | Production baseline or prior build | Verified after remediation |
|---|---|---|
| 2008 Effingham presidential results | The reported short URL returned one permanent redirect and the county URL returned HTTP 200 with vote totals. The earlier server error did not reproduce. | Regression check confirms one 301 to `/presidential/2008/georgia/effingham-county`, followed by a self-canonical HTTP 200 with votes and research links. |
| 2016 Jackson County House results | `/house/2016/georgia/jackson-county` returned HTTP 200 directly with vote totals. The earlier server error did not reproduce. | Regression check confirms a self-canonical HTTP 200 with votes and research links. A separate test proves a missing optional history shard can't take a current county result offline. |
| Valid and unsupported routes | Valid pages sampled in production returned 200. Unsupported clean URLs returned 404. Invalid legacy area identifiers could redirect to a nonexistent slug in the local Worker. | 294 archive routes returned 200 with the expected canonical. Unsupported years, absent places, and invalid contest selections returned 404 directly in regression tests. Older query-style explorer links retain their existing nearest-contest behavior. |
| Internal links | The archive index skip link pointed at a missing target. The feed’s 16 article URLs and news index URL used redirecting `.html` paths. | Repaired the skip target and changed the feed’s news and article URLs to their canonical paths. The static audit verified 3,298 internal HTML links using each document’s base URL. |
| Robots and sitemap | Live robots and sitemap index returned 200. The baseline build contained 163,502 unique sitemap URLs and zero duplicates. | Production-domain robots grants crawler access and points to the index. The build verified all 109 XML shards and all 163,502 URLs against generated pages or election catalogs. All 90 static sitemap pages were self-canonical and free of noindex. No duplicate entries were found. |
| Metadata | Fifty state judiciary pages reused the directory description. Nine research pages lacked standard Open Graph and Twitter card metadata. | Each judiciary page now has a state-specific description and matching Open Graph title. All nine research pages have social metadata. The build checks descriptions, canonicals and Open Graph URLs against the production domain. |
| Structured data | All 16 article JSON-LD records pointed to redirecting article URLs. Breadcrumb JSON-LD for alternate contests ended at the parent results URL. | All 16 article records use the canonical article URL and pass JSON, required field, image and date checks. The archive sample passed checks for breadcrumb structure, item positions and canonical endpoints. Alternate-contest breadcrumbs end at that contest. |
| HTML content and build | Public raw responses showed archived results and analysis at `/presidential/2024` and findings and supporting rows at `/insights/political-shifts/`. | Of 294 successful Worker responses, 210 included archived vote tables. The sample included year, state and local routes across the election archive. Tests also check national and state analysis plus research findings and data tables without executing JavaScript. The production build completed and all 78 tests passed. |

No election pages were removed or newly marked noindex. Existing canonicals and legacy compatibility were preserved. The build audit validates the full sitemap against available data and files. The 294-route sample is a separate runtime check, rather than an HTTP test of all 163,502 URLs.

## Search Console and representative URLs

The December 7 Search Console export contains **Performance on Search** data. It has no Page Indexing or URL Inspection classifications. The live checks below use real search landing pages from that export. They establish current HTTP, canonical and HTML behavior, but cannot establish which URLs currently have the *Discovered – currently not indexed* label.

| URL in export | What the live check showed |
|---|---|
| `/presidential/1976/pennsylvania` | 200, self-canonical, archived vote totals present in HTML |
| `/presidential/1980/illinois/bureau` | One hop to `/presidential/1980/illinois/bureau-county`, 200, canonical target serves results in HTML |
| `/senate/2022/new-york/suffolk-county` | 200, self-canonical, archived vote totals present in HTML |
| Reported Effingham and Jackson URLs | Both work today. Neither appears in the available performance export. |

The remaining account-level check requires actual example URLs from the Page Indexing report or authenticated URL Inspection. For each example, compare the live test, Google’s last recorded crawl and canonical, the referring sitemap, and whether the example is a current canonical or a legacy alias. A sitemap and a crawlable HTTP response support discovery, while indexing decisions remain with Google.

## Reproduction

From the repository root, build with `python scripts/build.py` and run `npm test`. The build runs `scripts/audit-technical-seo.py` after generating research pages and finalized sitemaps. The route suite covers the two reported URLs, missing history, direct 404s, the archive skip link, and alternate-contest structured data.

# National congressional research

The national snapshot adds 49 states to the separately maintained Washington research. It covers the sitting 119th Congress roster in content/national-profiles.json. All downloads happen offline. The public build reads compressed state and chamber files, generates HTML and writes searchable roll calls per member. Never publish the raw FEC individual file, filing PDFs or the scratch cache.

## Rebuild

Use Python 3.12, Node 22 and Poppler's pdftotext. Install requirements.txt and use a fresh scratch directory outside the repository. Allow space for several gigabytes of official files.

```sh
python scripts/national-research.py "$(mktemp -d)" refresh
python scripts/build.py
npm test
```

The Tuesday workflow runs only on main. Manual runs default to validation only. Scheduled updates stop at the end of the 119th Congress. Check the new roster, districts, financial cycles and congressional session before extending coverage. The Washington job maintains the chamber totals used for XML retrieval. A failed retrieval or failed validation prevents the national data commit.

## Attribution and limits

- Match FEC candidate IDs from the reviewed roster to the correct state, office and cycle-specific principal committee. Prefer the candidate financial summary. The all-candidates file supplies a less granular fallback for off-cycle and other missing records. Its total individual amount cannot distinguish itemized and unitemized receipts.
- Reuse Washington's direct contribution and refund calculations. Show captured independent expenditures separately using PAS2 codes 24E and 24A. These processed records may lag filings. Industry groups are a selection of committee IDs. The map aggregates principal committee IND receipts coded 15 or 15E with no memo flag. Only positive state totals are displayed.
- Match House reports by seat, surname and first initial, then check PDF identity using filing number, member status and district. Annual values are partial finite bands. The stock summary requires a positive match for every tagged stock row in Schedule A and excludes reports flagged for amendment review. No missing report is classified as zero. Transaction extracts cover recognizable ticker and value rows from periodic filings and may include revised filings. Do not total them as unique trades. Senate disclosures require manual review.
- Match House votes by Bioguide ID and Senate votes by LIS ID. Calculate alignment using the affiliation on the roll. The voting denominator uses recorded classifications only. Independent affiliations do not receive a major-party alignment score for those votes.
- Use GovInfo BILLSTATUS XML for eight bill and resolution types. Exclude withdrawn cosponsorships. Enacted counts use law records. The cross-party measure samples up to ten recent cosponsored measures with identifiable major-party sponsors.

# Candidate PAC and stock disclosures — December 18, 2026

The Campaign finance section of all 12 Washington congressional profiles now includes two independent snapshots (no browser API requests).

## PAC contributions

Refresh from the repository root with a new cache directory:

`python scripts/refresh-candidate-donors.py --cache /tmp/tes-fec-2026-12-18`

The 2026 FEC PAS2, committee master and OTH datasets are fetched by the script. Only direct donor-side 24K records matched to the candidate and principal committee are included; memo records and independent expenditures are excluded. Retain the latest observed record per filing committee and transaction ID. The full, positive committee-level contribution totals are classified using the reported committee and interest-group codes, not names. PAC codes N/Q/V/W with interest-group code C count as corporate. W in the interest-group field is a separate non-stock corporation category; trade, membership, cooperative, labor and unclassified PACs are distinct.

Subtract positive, same-cycle, campaign-reported code 22Z refund totals from the same committee ID up to the donor's gross amount. A donor's refund cannot offset a different donor. These are matched net amounts in the processed files, not a guarantee that the campaign received every reported contribution, nor a comprehensive accounting of all campaign receipts or outside spending. Campaign-reported committee summary totals and the original gross top-15 directory remain separate. A zero tag is not a career-long assertion.

Data files: PAS2 and OTH dated 2026-12-13, committee master dated 2026-12-17. For Pramila Jayapal, C00930727 (Little Tech PAC) reported $1,500 on July 1, 2026; the principal campaign committee reported a $1,500 refund on July 13. Net matched corporate PAC balance is therefore $0 in this snapshot. Raw downloads are not committed or served; only public committee aggregates are tracked.

## Stock disclosures

`content/candidate-stock-disclosures.json` is a reviewed snapshot of official calendar-year 2025 annual financial reports. All 10 House reports and both Senate reports were reviewed; the latest amended annual filing was used for Baumgartner and Gluesenkamp Perez. The disclosure source links are stored per member, and Senate readers may need to accept the public access statement to view them.

Include individually identified stocks with a nonzero year-end disclosed value (House code ST; equivalent Senate stock category), including positions in IRAs and those owned by the filer, spouse, jointly or dependent children. Exclude mutual funds, ETFs, pensions, privately owned businesses, underlying holdings of blind trusts, and sold positions with no year-end value. Add disclosed low and high bounds separately; do not turn ranges into exact present-day valuations. Unknown coverage is not zero. The values are not present-day balances or net worth.

When updating, review new annual filings/amendments and the asset rows before replacing the dated snapshot. Note any opaque stock exposure explicitly. The green badge requires a classified, nonempty FEC committee snapshot with zero net corporate PAC contributions after matched refunds. Stock filings have no effect on eligibility. No live portfolio or periodic transaction tracker is implied.

## Validation

`node --test scripts/candidate-profiles.test.mjs scripts/candidate-profile-ui.test.mjs scripts/candidate-disclosures.test.mjs`

Run the normal Python build and review the candidate pages after any data refresh. New content is static HTML, not dependent on a browser API key or new service.

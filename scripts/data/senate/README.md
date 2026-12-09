# Senate historical extension

`python scripts/import-senate-history.py` rebuilds only the 1928–2002 files.
The normal site build uses the committed JSON assets and makes no source requests.
Existing 2004+ results and county returns are not rewritten by this importer.

## Source snapshots

- Sai Zhang, *U.S. Congressional Election Results, 1920–1974 (House and Senate)*,
  Harvard Dataverse V3, https://doi.org/10.7910/DVN/WBEYJN, CC0.
  Downloaded from the author's linked code repository. The full CSV is preserved with lossless gzip compression.
- MIT Election Data and Science Lab, *U.S. Senate statewide*,
  https://doi.org/10.7910/DVN/PEJ5QU, CC0. The input here is the 1976–2002 subset
  of MEDSL's public `constituency-returns/1976-2018-senate.csv` release.
  It is not claimed to be Dataverse V8. Later source rows were discarded; the
  retained rows are ASCII, serialized as UTF-8 CSV and losslessly gzip-compressed. The original full file has
  malformed text in later years that are outside this import.

`sources.json` records immutable upstream commit URLs, retrieval date, and SHA-256
checksums of the original downloaded files. The MEDSL checksum is for the full
upstream file, not the filtered input in this directory.

## Scope and transformations

There are 1,344 contest/round records in 38 even-year files, 1928–2002.
These are statewide candidate returns, not county results or full Senate chamber
composition. Odd-year special elections between these general-election years are
not comprehensively covered. No counties or votes are inferred.

- Group by year, state, source contest/district, special flag, term, and stage.
- Combine a candidate's ballot lines without counting them as separate opponents.
  A named write-in candidate remains a candidate, including 1954 Strom Thurmond.
- Keep Farmer–Labor, Progressive, Conservative, and independent parties separate
  from Democrats and Republicans according to historical source labels.
- Retain published MEDSL statewide totals. Minnesota 2002 has three more votes
  in that total than in the itemized candidate rows; a displayed note explains it.
- Treat Arkansas 1966's -1 tally and Louisiana's four 1/1 uncontested markers as
  unavailable vote totals, never as zero-vote returns or 100% shares.
- Retain both 1958 Alaska regular contests and all three 1954 Nebraska contests.
- Correct Tennessee 1964 Ross Bass to a special election, per the House biography:
  https://history.house.gov/People/Listing/B/BASS%2C-Ross-%28B000223%29/
- Count Vermont 1968 George Aiken's Democratic and Republican ballot lines once,
  under his Republican affiliation, as identified by the Senate:
  https://www.senate.gov/artandhistory/history/common/image/VT_Aiken_George.htm
- Preserve the disputed 1974 New Hampshire tally without assigning a final win.
  The Senate declared the seat vacant and a new election was held in 1975:
  https://www.senate.gov/about/origins-foundations/electing-appointing-senators/contested-senate-elections/137Durkin_Wyman.htm

Display names are title-cased and one malformed pair of quotation marks is
repaired. Source spelling is otherwise retained; it has not been independently
verified for every candidate. These sources are compilations of election records,
not a claim of a new certification or a verified present-day officeholder roster.

## Historical county returns (first batch)

The statewide importer also runs `import-senate-counties.py`, which can be run
separately. It uses the committed 1990–2002 Senate subset of Paul Heideman
(2026), *U.S. county-level election results*, v1.0.0,
https://doi.org/10.5281/zenodo.22976553 (compilation: CC BY 4.0).
These state-years originate in the Algara & Amlani historical dataset (CC0).
`county-sources.json` records the full original CSV checksum;
`county-provenance.csv.gz` retains the applicable upstream source metadata.
Source CSV values are unchanged in the filtered, losslessly compressed input.

Only regular contests are imported. Each party's county sum must agree with
the independent statewide archive within 0.1% or 20 votes, whichever is greater.
This is a conservative screening rule, not a certification claim. Records with
wrong-round, fusion-line or other material discrepancies are withheld, not
rescaled. `county-import-audit.json` lists accepted and excluded state-years.

The batch adds 12,760 county-contest records in 190 state-years, 1990–2002.
The two major-party nominees are named only where the statewide party match is
unambiguous. Other candidates remain explicitly grouped; they are not assigned
to an individual independent/minor-party candidate. Missing or zero-total
county rows are not converted into election pages. Specials, 1928–1988 and the
34 excluded state-years remain statewide-only. Existing 2004+ data is untouched.

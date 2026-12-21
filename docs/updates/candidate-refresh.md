# Candidate profile refresh — Washington pilot

## Operations

[Actions → Refresh candidate profiles](https://github.com/forentcorporation-ux/the-election-standard/actions/workflows/candidate-refresh.yml).
The workflow runs on Tuesdays at 12:41 UTC (4:41 AM PST, 5:41 AM PDT). Both workflows use the same concurrency group and check out the latest main after acquiring the lock. Only a successful full refresh advances the check date. Use **Run workflow** to perform an immediate check, optionally selecting the weekly PAC download or dry run. Scheduled Actions can be delayed and GitHub disables them after 60 days of public-repository inactivity.

- Tuesdays: official FEC candidate summary CSV; two-year OpenFEC totals endpoint for IDs absent from the CSV. Patty Murray’s original 2023–26 seed is deliberately normalized to 2025–26 on the first verified refresh, so it uses the same period as other members; the older seed remains in Git history. Set the optional repository Actions secret `FEC_API_KEY` for reliable fallback quota; otherwise uses the public DEMO_KEY, which is rate limited. No API key is sent to site visitors.
- Tuesdays: PAS2, committee master, OTH contribution/refund ZIP files. The large raw files are temporary; only changed aggregate committee lists are committed.
- Tuesdays: newest 12 House and Senate roll calls from Clerk/Senate XML, matched using official member identifiers. These complement (not overwrite) editorial vote selections.
- Tuesdays: Congress.gov sponsored legislation via a public demo key, or preferably when `CONGRESS_API_KEY` is configured in Settings → Secrets and variables → Actions. The free key is available from https://api.congress.gov/. If quota or validation fails, previous editorial bill selection is retained.
- Tuesdays: House Clerk financial filing index, current and prior year, matching name and district. Stores latest original/annual, amendment, or periodic transaction filing metadata only. Never calculates live holdings from transaction notices. Senate disclosures, individual stock valuations, biography, committee assignments and geographic totals are still editorial review tasks.
- The 119th Congress and FEC 2025–26 cycle are intentionally pinned. Before expanding or moving to the 120th Congress, review each identity and committee, election-cycle semantics and chamber data URLs. Old-cycle finance amendments can continue to be checked.

## Failures and publishing

A failed download, missing candidate row, mismatched ID, coverage regression, suspicious decline or invalid amount retains the last good snapshot for the affected record/source. The workflow summary records checks and errors. The final step makes source errors visible as failed runs even when other independent verified changes can publish. Configure GitHub Actions notifications for failed runs. Investigate source changes before overriding guards. A completed full check publishes a dated receipt together with any verified changes. The public `/candidates/data-status` page shows published source coverage, not a fabricated real-time check timestamp.

When verified data changes, the workflow runs the full site build, technical SEO audit and test suite. It commits only the allowlisted compact JSON snapshots and check date to main using the scoped workflow token. A non-forced push rejects concurrent editor changes; rerun on the new head. Cloudflare's existing Git integration is expected to deploy the commit. Confirm that Cloudflare Pages and Workers check-runs appear and the public site reflects the new snapshot on the first automated data commit; GitHub Actions success alone is not proof of production deployment. If either integration does not react to bot pushes, use a narrowly scoped GitHub app token or a Cloudflare deployment hook after review; never store secrets in repository content.

The workflow uses standard GitHub-hosted runners; no new Cloudflare databases, paid cron jobs, live visitor API requests or per-candidate deployment jobs. A successful weekly refresh can trigger a deployment even when only the check date changes.

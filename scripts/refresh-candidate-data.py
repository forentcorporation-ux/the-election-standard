"""Refresh dated Washington profile snapshots, never serve remote data to visitors.

The 119th Congress and 2025–26 FEC cycle are deliberately pinned. A roster/cycle
migration requires editorial review. No raw downloads or personal donor records
are saved to the repository. Each source is validated before replacing its file.
"""
import argparse
import copy
import csv
import datetime as dt
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from decimal import Decimal
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"
CYCLE, CONGRESS, SESSION = 2026, 119, 2
CSV_URL = f"https://www.fec.gov/files/bulk-downloads/{CYCLE}/candidate_summary_{CYCLE}.csv"
HOUSE_INDEX = f"https://clerk.house.gov/evslegacy/{CYCLE}/index.asp"
SENATE_INDEX = f"https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_{CONGRESS}_{SESSION}.xml"
SENATE_IDS = {"C000127": "S275", "M001111": "S229"}
HOUSE_NAMES = {
    "suzan-delbene": ("Suzan", "DelBene"), "rick-larsen": ("Rick", "Larsen"),
    "marie-gluesenkamp-perez": ("Marie", "Gluesenkamp Perez"),
    "dan-newhouse": ("Dan", "Newhouse"), "michael-baumgartner": ("Michael", "Baumgartner"),
    "emily-randall": ("Emily", "Randall"), "pramila-jayapal": ("Pramila", "Jayapal"),
    "kim-schrier": ("Kim", "Schrier"), "adam-smith": ("Adam", "Smith"),
    "marilyn-strickland": ("Marilyn", "Strickland"),
}
MONEY = {
    "receipts": ("Total_Receipt", "receipts"),
    "spending": ("Total_Disbursement", "disbursements"),
    "cash": ("Cash_On_Hand_COP", "last_cash_on_hand_end_period"),
    "itemized": ("Individual_Itemized_Contribution", "individual_itemized_contributions"),
    "unitemized": ("Individual_Unitemized_Contribution", "individual_unitemized_contributions"),
    "party": ("Party_Committee_Contribution", "political_party_committee_contributions"),
    "otherCommittee": ("Other_Committee_Contribution", "other_political_committee_contributions"),
    "candidate": ("Cand_Contribution", "candidate_contribution"),
    "transfers": ("Transfer_From_Other_Auth_Committee", "transfers_from_other_authorized_committee"),
}
VOTE_CHOICES = {"Yea": "Yea", "Nay": "Nay", "Aye": "Yea", "No": "Nay",
                "Present": "Present", "Not Voting": "Not Voting"}

def load(name):
    return json.loads((CONTENT / name).read_text(encoding="utf-8"))

def save(name, old, value):
    if old == value:
        return False
    encoded = json.dumps(value, indent=2, ensure_ascii=True) + "\n"
    if name == "candidate-finance.json":
        encoded = re.sub(r'(?m)^          \{\n(?:            [^\n]+\n)+          \}(,?)$',
                         lambda m: '          ' + json.dumps(json.loads(m.group(0).strip().rstrip(',')), separators=(',', ':')) + m.group(1), encoded)
    path = CONTENT / name
    tmp = path.with_suffix(".tmp")
    tmp.write_text(encoded, encoding="utf-8")
    tmp.replace(path)
    return True

def fetch(cache, name, url, *, limit=500_000_000):
    """A temporary, per-run cache. Never persist raw source files to Git."""
    path = cache / name
    if not path.exists():
        tmp = path.with_suffix(".download")
        vote_file = name.startswith(("s-", "h-")) and name.endswith(".xml")
        seconds = "45" if limit <= 15_000_000 else "300"
        retry = ["--retry-all-errors"] if vote_file else []
        result = subprocess.run(["curl", *retry, "--fail", "--silent", "--show-error", "--location",
                                 "--retry", "2", "--retry-delay", "2", "--connect-timeout", "20",
                                 "--max-time", seconds, "--max-filesize", str(limit), "--output", str(tmp), url],
                                capture_output=True, timeout=950)
        if result.returncode:
            tmp.unlink(missing_ok=True)
            # Never print API URLs, response bodies, or keys.
            raise RuntimeError(f"{name}: download failed (curl {result.returncode})")
        if not tmp.stat().st_size:
            raise ValueError(f"{name}: empty response")
        tmp.replace(path)
    return path

def day(value, fmt):
    return dt.datetime.strptime(value, fmt).date().isoformat()

def amount(value):
    d = Decimal(str(value).replace(",", ""))
    if not d.is_finite() or d < 0 or d != d.quantize(Decimal(".01")):
        raise ValueError("Invalid amount")
    return float(d)

def financial_row(row, source, previous, *, normalize_window=False):
    i = 0 if source == "csv" else 1
    fields = {key: amount(row[names[i]]) for key, names in MONEY.items()}
    if sum(Decimal(str(fields[k])) for k in MONEY if k not in ("receipts", "spending", "cash")) > Decimal(str(fields["receipts"])):
        raise ValueError("Receipt categories exceed total")
    start = day(row["Coverage_Start_Date"], "%m/%d/%Y") if i == 0 else day(row["coverage_start_date"][:10], "%Y-%m-%d")
    end = day(row["Coverage_End_Date"], "%m/%d/%Y") if i == 0 else day(row["coverage_end_date"][:10], "%Y-%m-%d")
    if (start != previous["from"] and not normalize_window) or start != f"{CYCLE-1}-01-01" or not start <= end <= f"{CYCLE}-12-31" or end < previous["to"]:
        raise ValueError("Regressed or unexpected finance coverage")
    if not normalize_window and previous["receipts"] and fields["receipts"] < previous["receipts"] * .5:
        raise ValueError("Receipts decreased by over 50%; review amendment")
    return {**previous, **fields, "from": start, "to": end}

def refresh_summary(cache, roster, finance):
    with fetch(cache, "candidate-summary.csv", CSV_URL, limit=20_000_000).open(encoding="utf-8-sig", newline="") as f:
        csv_rows = list(csv.DictReader(f))
    if len(csv_rows) < 500:
        raise ValueError("Candidate summary appears incomplete")
    wanted = {m[2] for m in roster}
    rows = {}
    for row in csv_rows:
        if row.get("Cand_Id") in wanted:
            if row["Cand_Id"] in rows:
                raise ValueError("Duplicate candidate in summary")
            rows[row["Cand_Id"]] = row
    updated = copy.deepcopy(finance)
    problems = []
    for slug, _, fec, *rest in roster:
        try:
            row = rows.get(fec)
            if row:
                if row["Cand_Office_St"] != "WA" or row["Cand_Office"].upper() != fec[0]:
                    raise ValueError("Candidate identity mismatch")
                source = "csv"
            else:
                # The candidate CSV excludes some non-election-year candidates.
                # Use the official two-year candidate totals endpoint, not a
                # multi-cycle election-total estimate or a missing-data zero.
                query = urlencode({"cycle": CYCLE, "election_full": "false", "api_key": os.environ.get("FEC_API_KEY") or "DEMO_KEY"})
                data = json.loads(fetch(cache, fec+"-totals.json", f"https://api.open.fec.gov/v1/candidate/{fec}/totals/?{query}", limit=2_000_000).read_text())
                results = data["results"]
                if len(results) != 1 or data["pagination"]["pages"] != 1:
                    raise ValueError("Ambiguous candidate totals")
                row = results[0]
                if row["candidate_id"] != fec or row["cycle"] != CYCLE or row["election_full"] is not False:
                    raise ValueError("Mismatched candidate/cycle")
                source = "api"
            previous = finance["members"][slug]
            # One-time, explicitly scoped normalization of Murray's original
            # 2023–26 election-period seed to comparable 2025–26 totals.
            normalize_window = fec == "S2WA00189" and previous["from"] == "2023-01-01"
            updated["members"][slug] = financial_row(row, source, previous, normalize_window=normalize_window)
        except (ValueError, KeyError, TypeError, RuntimeError, ArithmeticError, OSError, subprocess.SubprocessError) as e:
            problems.append(f"{slug}: {type(e).__name__}")
    if updated != finance:
        updated["asOf"] = max(finance["asOf"], dt.datetime.now(dt.timezone.utc).date().isoformat())
    return updated, problems

def refresh_pacs(cache, roster, finance):
    spec = importlib.util.spec_from_file_location("donors", ROOT / "scripts/refresh-candidate-donors.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    targets = {m[2]: (m[0], finance["members"][m[0]]["committee"]) for m in roster}
    paths = [fetch(cache, name, url) for name, url in (("pas226.zip", module.PAS), ("cm26.zip", module.CM), ("oth26.zip", module.OTH))]
    dates = []
    for p in paths:
        with zipfile.ZipFile(p) as z:
            if len(z.infolist()) != 1 or z.infolist()[0].file_size < 100_000:
                raise ValueError("FEC source appears incomplete")
            dates.append(dt.date(*z.infolist()[0].date_time[:3]).isoformat())
    tops = module.aggregate(*paths[:2], targets, paths[2])
    updated = copy.deepcopy(finance)
    for slug, _ in targets.values():
        old = finance["members"][slug]["donors"]
        entries = tops[slug]
        if not entries or len(entries) < len(old["entries"]) * .5:
            raise ValueError(f"{slug}: missing or materially reduced committee listing")
        if any(date < old[k] for date, k in zip(dates, ("fileDate", "classificationDate", "refundDate"))):
            raise ValueError(f"{slug}: source file date regressed")
        if sum(r["amount"] for r in entries) < sum(r["amount"] for r in old["entries"]) * .5:
            raise ValueError(f"{slug}: large committee receipt decrease; review")
        if entries != old["entries"]:
            updated["members"][slug]["donors"] = {**old, "entries": entries, **dict(zip(("fileDate", "classificationDate", "refundDate"), dates))}
    return updated

def required(root, path):
    value = root.findtext(path)
    if not value or not value.strip():
        raise ValueError(f"Missing XML field: {path}")
    return " ".join(value.split())

def house_window(html, year):
    # The Clerk paginates the index. The newest page can have just one vote.
    import html as markup
    from urllib.parse import parse_qs, urlsplit
    numbers = set()
    for href in re.findall(r"""href\s*=\s*["']([^"']+)["']""", html, re.I):
        link = urlsplit(markup.unescape(href).lower())
        query = parse_qs(link.query)
        if query.get("year") == [str(year)]:
            numbers.update(int(x) for x in query.get("rollnumber", []) if x.isdecimal())
        match = re.fullmatch(fr"/evs/{year}/roll(\d+)(?:\.xml)?", link.path)
        if match:
            numbers.add(int(match[1]))
    latest = max(numbers, default=0)
    if not 12 <= latest <= 5000 or str(CONGRESS) not in html:
        raise ValueError("House index incomplete")
    return list(range(latest, latest-12, -1))

def recent_rolls(cache, roster, old):
    """Latest twelve recorded votes per chamber, separate from editorial picks."""
    result = {"congress": CONGRESS, "session": SESSION, "members": {m[0]: [] for m in roster}}
    house = {m[1]: m[0] for m in roster if m[4] is not None}
    senate = {SENATE_IDS[m[1]]: m[0] for m in roster if m[4] is None}
    h = fetch(cache, "house-index.html", HOUSE_INDEX, limit=10_000_000).read_text()
    rolls = house_window(h, CYCLE)
    s = ET.parse(fetch(cache, "senate-index.xml", SENATE_INDEX, limit=10_000_000)).getroot()
    if required(s, "congress") != str(CONGRESS) or required(s, "session") != str(SESSION):
        raise ValueError("Wrong Senate session")
    srolls = sorted({int(required(v, "vote_number")) for v in s.findall("votes/vote")}, reverse=True)
    if len(srolls) < 12:
        raise ValueError("Senate index incomplete")
    # Limit concurrent I/O and avoid spending runner time waiting serially.
    requests = [(f"h-{CYCLE}-{n}.xml", f"https://clerk.house.gov/evs/{CYCLE}/roll{n:03}.xml") for n in rolls[:12]]
    requests += [(f"s-{CYCLE}-{n}.xml", f"https://www.senate.gov/legislative/LIS/roll_call_votes/vote{CONGRESS}{SESSION}/vote_{CONGRESS}_{SESSION}_{n:05}.xml") for n in srolls[:12]]
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda pair: fetch(cache, *pair, limit=5_000_000), requests))
    for chamber, nums, targets in (("house", rolls, house), ("senate", srolls, senate)):
        # Re-fetch the recent window to catch amendments; no time-only changes.
        for n in nums[:12]:
            if chamber == "house":
                xml = f"https://clerk.house.gov/evs/{CYCLE}/roll{n:03}.xml"
                root = ET.parse(fetch(cache, f"h-{CYCLE}-{n}.xml", xml, limit=5_000_000)).getroot()
                meta = root.find("vote-metadata")
                if required(meta, "congress") != str(CONGRESS) or int(required(meta,"rollcall-num")) != n or required(meta, "session") != "2nd":
                    raise ValueError("Wrong House roll call")
                question = required(meta, "vote-question")
                measure = (meta.findtext("legis-num") or "").strip() or f"Roll call {n}"
                title = (meta.findtext("vote-desc") or question).strip()
                date = day(required(meta, "action-date"), "%d-%b-%Y")
                outcome = required(meta, "vote-result")
                url = f"https://clerk.house.gov/Votes/{CYCLE}{n:03}"
                matches = [(v.find("legislator").get("name-id"), required(v,"vote")) for v in root.findall("vote-data/recorded-vote") if v.find("legislator") is not None and v.find("legislator").get("name-id") in targets and v.find("legislator").get("state") == "WA"]
            else:
                prefix = f"https://www.senate.gov/legislative/LIS/roll_call_votes/vote{CONGRESS}{SESSION}/vote_{CONGRESS}_{SESSION}_{n:05}"
                root = ET.parse(fetch(cache, f"s-{CYCLE}-{n}.xml", prefix+".xml", limit=5_000_000)).getroot()
                if required(root,"congress") != str(CONGRESS) or required(root,"session") != str(SESSION) or int(required(root,"vote_number")) != n:
                    raise ValueError("Wrong Senate roll call")
                question = required(root, "question")
                measure = (root.findtext("document/document_name") or "Roll call "+str(n)).strip()
                title = (root.findtext("vote_title") or question).strip()
                date = day(required(root,"vote_date").split(",")[0]+", "+required(root,"vote_date").split(",")[1].strip(), "%B %d, %Y")
                outcome = required(root, "vote_result")
                url = prefix+".htm"
                matches = [(required(v,"lis_member_id"),required(v,"vote_cast")) for v in root.findall("members/member") if v.findtext("lis_member_id") in targets and v.findtext("state") == "WA"]
            if set(k for k,_ in matches) != set(targets) or len(matches) != len(targets) or not date.startswith(str(CYCLE)):
                raise ValueError(f"{chamber} {n}: incomplete or mismatched delegation roll call")
            for k, vote in matches:
                if vote not in VOTE_CHOICES:
                    raise ValueError(f"{chamber} {n}: unknown vote")
                result["members"][targets[k]].append({"date": date, "measure": measure, "title": title, "question": question, "outcome": outcome, "topic": "Recent roll calls", "url": url, "vote": VOTE_CHOICES[vote]})
    for slug, entries in result["members"].items():
        prior = old.get("members", {}).get(slug, [])
        if prior and entries[0]["date"] < prior[0]["date"]:
            raise ValueError("Roll-call coverage regressed")
    return result

def legislation(cache, roster, old):
    key = os.environ.get("CONGRESS_API_KEY") or "DEMO_KEY"
    result = copy.deepcopy(old)
    query = urlencode({"api_key": key, "format": "json", "limit": 100})
    requests = [(m[1]+"-bills.json", f"https://api.congress.gov/v3/member/{m[1]}/sponsored-legislation?{query}") for m in roster]
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(lambda pair: fetch(cache, *pair, limit=5_000_000), requests))
    for slug, bioguide, *_ in roster:
        path = fetch(cache, bioguide+"-bills.json", f"https://api.congress.gov/v3/member/{bioguide}/sponsored-legislation?{query}", limit=5_000_000)
        data = json.loads(path.read_text())
        items = data["sponsoredLegislation"]
        if not items and old["members"][slug]:
            raise ValueError(f"{slug}: empty legislation response")
        bills = []
        for item in items:
            if item["congress"] != CONGRESS:
                continue
            # This panel is bills/resolutions only, not sponsored amendments.
            if item.get("type") is None and item.get("amendmentNumber"):
                continue
            if item.get("type") not in {"HR","S","HRES","SRES","HJRES","SJRES","HCONRES","SCONRES"}:
                raise ValueError("Unrecognized legislation type")
            bill = {"congress": CONGRESS, "type": item["type"], "number": str(item["number"]), "title": item["title"],
                    "introduced": day(item["introducedDate"], "%Y-%m-%d"), "latestAction": {"actionDate": item["latestAction"]["actionDate"], "text": item["latestAction"]["text"]}}
            if not re.fullmatch(r'\d+',bill["number"]) or not bill["title"] or not bill["latestAction"]["text"]:
                raise ValueError("Invalid bill record")
            day(bill["latestAction"]["actionDate"], "%Y-%m-%d")
            bills.append(bill)
        bills.sort(key=lambda b:(b["introduced"],int(b["number"])), reverse=True)
        if old["members"][slug] and bills and bills[0]["introduced"] < max(b["introduced"] for b in old["members"][slug]):
            raise ValueError(f"{slug}: sponsored bill list regressed")
        if not bills and old["members"][slug]:
            raise ValueError(f"{slug}: no matching Congress data")
        result["members"][slug] = bills[:8]
    if result["members"] != old["members"]:
        result["retrieved"] = dt.datetime.now(dt.timezone.utc).date().isoformat()
    return result, "Sponsored bills checked" + (" with public demo quota" if key == "DEMO_KEY" else "")

def house_filings(cache, roster, old):
    """Track official index metadata only. Never infer holdings from filing type."""
    yr = dt.datetime.now(dt.timezone.utc).year
    rows = []
    for index_year in (yr-1, yr):
        source = f"https://disclosures-clerk.house.gov/public_disc/financial-pdfs/{index_year}FD.zip"
        p = fetch(cache, f"{index_year}FD.zip", source, limit=10_000_000)
        with zipfile.ZipFile(p) as z:
            found = list(csv.DictReader(io.TextIOWrapper(z.open(f"{index_year}FD.txt"), encoding="utf-8-sig"), delimiter="\t"))
        if len(found) < 10:
            raise ValueError("House disclosure index unexpectedly small")
        rows.extend(found)
    result = copy.deepcopy(old)
    norm = lambda s: re.sub(r"[^a-z]", "", s.lower())
    for slug, _, _, _, district, *_ in roster:
        if district is None:
            continue
        first, last = HOUSE_NAMES[slug]
        docs = []
        for r in rows:
            if r["StateDst"] != f"WA{district:02}" or r["FilingType"] not in {"P","O","A"}:
                continue
            if norm(r["Last"]) != norm(last) or not norm(r["First"]).startswith(norm(first)):
                continue
            if not re.fullmatch(r'\d+', r["DocID"]):
                raise ValueError("Invalid report ID")
            docs.append({"id":r["DocID"], "type":r["FilingType"], "filed":day(r["FilingDate"],"%m/%d/%Y"), "indexYear":int(r["Year"])})
        if docs:
            latest = max(docs, key=lambda r:(r["filed"],int(r["id"])))
            prior = old.get("members",{}).get(slug)
            if prior is None or latest["filed"] >= prior["filed"]:
                annual = [d for d in docs if d["type"] in {"O","A"}]
                if annual:
                    latest = {**latest, "latestAnnual": max(annual, key=lambda r:(r["filed"],int(r["id"])))}
                result.setdefault("members",{})[slug] = latest
    return result

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pac", action="store_true", help="Also refresh the large weekly FEC committee datasets")
    parser.add_argument("--cache", type=Path, help="Use explicit cache only for local reproducible tests")
    parser.add_argument("--dry-run", action="store_true", help="Check sources without modifying snapshots")
    args = parser.parse_args()
    roster = load("candidate-profiles.json")["members"]
    problems, report = [], []
    def run(label, name, fn):
        old = load(name)
        try:
            new = fn(old)
            if isinstance(new, tuple):
                new, notes = new
                if isinstance(notes, list):
                    problems.extend(label+": "+n for n in notes)
                else:
                    report.append(label+": "+notes)
            changed = new != old
            if changed and not args.dry_run:
                save(name, old, new)
            report.append(label+": "+("verified changes" if changed else "no changes"))
        except Exception as e:
            problems.append(f"{label}: {type(e).__name__}: {str(e)[:200]}" if isinstance(e, (ValueError,RuntimeError)) else f"{label}: {type(e).__name__}")
    with tempfile.TemporaryDirectory(prefix="tes-refresh-") as tmp:
        cache = args.cache or Path(tmp)
        cache.mkdir(parents=True, exist_ok=True)
        run("Campaign summaries", "candidate-finance.json", lambda old:refresh_summary(cache, roster, old))
        if args.pac:
            run("Committee contributions", "candidate-finance.json", lambda old:refresh_pacs(cache, roster, old))
        else:
            report.append("Committee contributions: weekly check not due")
        run("Recent floor votes", "candidate-recent-votes.json", lambda old:recent_rolls(cache, roster, old))
        run("Sponsored legislation", "candidate-legislation.json", lambda old:legislation(cache, roster, old))
        run("House filing index (review only)", "candidate-filing-index.json", lambda old:house_filings(cache, roster, old))
    report.append("Senate personal disclosures: manual primary-source review; no automated holdings changes.")
    lines = ["# Washington candidate data refresh", "", *("- "+x for x in report), *("- ATTENTION: "+x for x in problems)]
    print("\n".join(lines))
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write("\n".join(lines)+"\n")
    return 1 if problems else 0

if __name__ == "__main__":
    raise SystemExit(main())

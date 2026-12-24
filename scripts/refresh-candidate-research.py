"""Additional Washington research. Publish only validated aggregate snapshots.
Live API keys are read from the Actions environment, never from site assets.
Closed cycles are imported once, then retained. Official vote XML is fetched
incrementally; older roll numbers are backfilled in bounded batches.
"""
import argparse, copy, csv, datetime as dt, importlib.util, io, json, os, re, tempfile, zipfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlencode
from decimal import Decimal
import xml.etree.ElementTree as ET

def module(name, file):
    spec=importlib.util.spec_from_file_location(name, Path(__file__).with_name(file))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
base=module("base","refresh-candidate-data.py")
donors=module("donors","refresh-candidate-donors.py")
CYCLES=(2020,2022,2024)
FEC="https://api.open.fec.gov/v1/"
CONGRESS="https://api.congress.gov/v3/"
def api(cache, name, path, params, congress=False):
    key=os.environ.get("CONGRESS_API_KEY" if congress else "FEC_API_KEY") or "DEMO_KEY"
    query=urlencode({**params,"api_key":key},doseq=True)
    return json.loads(base.fetch(cache,name,(CONGRESS if congress else FEC)+path+"?"+query,limit=15_000_000).read_text())
def complete(data):
    if not isinstance(data["results"],list) or data["pagination"]["pages"]>1:
        raise ValueError("Incomplete aggregate")
    return data["results"]
def history(cache, roster, old, pacs=False):
    result=copy.deepcopy(old)
    for cycle in CYCLES:
        # Closed-cycle summary data is fetched once. Missing/non-election-year
        # candidates are queried by stable FEC ID, not treated as $0.
        if str(cycle) not in result.get("summaryCycles",[]):
            url=f"https://www.fec.gov/files/bulk-downloads/{cycle}/candidate_summary_{cycle}.csv"
            rows=list(csv.DictReader(base.fetch(cache,f"summary-{cycle}.csv",url,limit=20_000_000).open(encoding="utf-8-sig")))
            if len(rows)<500:raise ValueError("Historic summary missing")
            wanted={m[2] for m in roster}; found={}
            for row in rows:
                if row.get("Cand_Id") in wanted:
                    if row["Cand_Id"] in found:raise ValueError("Duplicate candidate ID")
                    found[row["Cand_Id"]]=row
            for slug,_,fec,*_ in roster:
                row=found.get(fec); source="csv"
                try:
                    if row is None and os.getenv("FEC_API_KEY"):
                        data=api(cache,f"{cycle}-{fec}-totals.json",f"candidate/{fec}/totals/",{"cycle":cycle,"election_full":"false"})
                        items=complete(data)
                        if len(items)==1 and items[0]["candidate_id"]==fec and items[0]["cycle"]==cycle and items[0]["election_full"] is False:
                            row=items[0];source="api"
                    if row is None:continue
                    i=0 if source=="csv" else 1
                    vals={k:base.amount(row[base.MONEY[k][i]]) for k in ("receipts","spending","itemized","unitemized")}
                    start=base.day(row["Coverage_Start_Date"],"%m/%d/%Y") if i==0 else row["coverage_start_date"][:10]
                    end=base.day(row["Coverage_End_Date"],"%m/%d/%Y") if i==0 else row["coverage_end_date"][:10]
                    if start!=f"{cycle-1}-01-01" or not start<=end<=f"{cycle}-12-31":continue
                    current=result["members"].setdefault(slug,{}).setdefault("cycles",{}).setdefault(str(cycle),{})
                    current.update(receipts=vals["receipts"],spending=vals["spending"],individual=round(vals["itemized"]+vals["unitemized"],2),start=start,end=end,source=url if i==0 else f"https://www.fec.gov/data/candidate/{fec}/?cycle={cycle}")
                except (ValueError,KeyError,TypeError,ArithmeticError):continue
            if os.getenv("FEC_API_KEY"):
                result.setdefault("summaryCycles",[]).append(str(cycle))
        if pacs and str(cycle) not in result.get("pacCycles",[]):
            y=str(cycle)[-2:]
            urls={k:f"https://www.fec.gov/files/bulk-downloads/{cycle}/{k}{y}.zip" for k in ("cn","cm","pas2","oth")}
            paths={k:base.fetch(cache,k+y+".zip",u) for k,u in urls.items()}
            candidate_rows={}
            for r in donors.ziprows(paths["cn"]):
                if len(r)>=10 and r[0] in {m[2] for m in roster} and re.fullmatch(r"C\d{8}",r[9]):
                    candidate_rows[r[0]]=r[9]
            targets={m[2]:(m[0],candidate_rows[m[2]]) for m in roster if m[2] in candidate_rows}
            if not targets:raise ValueError("Historic candidate committee identity absent")
            # Never substitute a current committee ID for a historical committee.
            tops=donors.aggregate(paths["pas2"],paths["cm"],targets,paths["oth"],cycle)
            for slug,committee in targets.values():
                rows=tops[slug]
                if not rows:continue # no record is not proof of zero
                if any(not r["committeeType"] for r in rows):continue
                corp=[r for r in rows if r["committeeType"] in ("Q","N","V","W") and r["organizationType"]=="C"]
                net=sum(max(0,Decimal(str(r["amount"]))-Decimal(str(r["refund"]))) for r in corp)
                target=result["members"].setdefault(slug,{}).setdefault("cycles",{}).setdefault(str(cycle),{})
                target.update(corporate=float(net),corporateSource=urls["pas2"],committee=committee)
            result.setdefault("pacCycles",[]).append(str(cycle))
    return result
def influence(cache,roster,old):
    result=copy.deepcopy(old); errors=[]
    for slug,_,fec,*_ in roster:
        member=result["members"].setdefault(slug,{})
        try:
            data=api(cache,f"{fec}-outside.json","schedules/schedule_e/by_candidate/",{"candidate_id":fec,"cycle":2026,"election_full":"false","per_page":100})
            rows=list(data["results"]); pages=data["pagination"]["pages"]
            if pages>30:raise ValueError("Aggregate exceeds pilot bounds")
            for i in range(2,pages+1):
                rows+=api(cache,f"{fec}-outside-{i}.json","schedules/schedule_e/by_candidate/",{"candidate_id":fec,"cycle":2026,"election_full":"false","per_page":100,"page":i})["results"]
            seen=set(); entries=[]
            for row in rows:
                k=(row["committee_id"],row["support_oppose_indicator"])
                if k in seen or row["candidate_id"]!=fec or row["cycle"]!=2026 or k[1] not in ("S","O"):raise ValueError("Mismatching outside spending")
                seen.add(k); val=Decimal(str(row["total"]))
                if not val.is_finite():raise ValueError("Invalid spending total")
                entries.append({"id":k[0],"name":row["committee_name"],"direction":k[1],"amount":float(val)})
            member["outside"]={"cycle":2026,"entries":sorted(entries,key=lambda r:(-r["amount"],r["id"],r["direction"]))}
        except Exception as e:errors.append(slug+" outside spending "+type(e).__name__)
        try:
            data=api(cache,f"{fec}-geo.json","schedules/schedule_a/by_state/by_candidate/",{"candidate_id":fec,"cycle":2026,"election_full":"false","per_page":100})
            rows=complete(data); entries=[]
            for row in rows:
                if row.get("candidate_id")!=fec or row.get("cycle")!=2026:raise ValueError("Wrong geography scope")
                if not row.get("state"):continue
                entries.append({"code":row["state"],"state":row.get("state_full") or row["state"],"amount":base.amount(row["total"])})
            if len({r["code"] for r in entries})!=len(entries):raise ValueError("Duplicate state")
            if entries:member["geography"]={"cycle":2026,"entries":sorted(entries,key=lambda r:(-r["amount"],r["code"]))}
        except Exception as e:errors.append(slug+" geography "+type(e).__name__)
    return result,errors
def bill_stats(cache,roster,old):
    # Keep each member's pagination sequential. Separate caches avoid races
    # when two members cosponsor the same measure.
    def check(member):
        folder=cache/member[1]
        folder.mkdir(exist_ok=True)
        return member[0],single_member_stats(folder,[member],old)
    result=copy.deepcopy(old)
    errors=[]
    with ThreadPoolExecutor(max_workers=3) as pool:
        for slug,(updated,issues) in pool.map(check,roster):
            result["members"][slug]=updated["members"][slug]
            errors.extend(issues)
    return result,errors

def single_member_stats(cache,roster,old):
    # Congress.gov list count includes amendments; enumerate and count only
    # bills/resolutions belonging to the 119th Congress. A missing action is not a law.
    result=copy.deepcopy(old);errors=[]
    for slug,bio,_,party,*_ in roster:
        member=result["members"].setdefault(slug,{})
        try:
            info=api(cache,bio+"-member.json",f"member/{bio}",{"format":"json"},True)["member"]
            if info["bioguideId"]!=bio:raise ValueError("Member identity mismatch")
            addr=info.get("addressInformation") or {}
            site=info.get("officialWebsiteUrl")
            if isinstance(site,str) and re.match(r"^https://[a-z0-9.-]+\.(house|senate)\.gov/?",site):
                member["contact"]={"website":site,"phone":addr.get("phoneNumber"),"office":addr.get("officeAddress"),"source":f"https://www.congress.gov/member/{slug}/{bio}"}
            stats={}
            for kind in ("sponsored","cosponsored"):
                rows=[]; offset=0
                while offset<15000:
                    data=api(cache,f"{bio}-{kind}-{offset}.json",f"member/{bio}/{kind}-legislation",{"format":"json","limit":250,"offset":offset},True)
                    batch=data[kind+"Legislation"]
                    if not batch:break
                    rows.extend(x for x in batch if x.get("congress")==119 and x.get("type") in ("HR","S","HRES","SRES","HJRES","SJRES","HCONRES","SCONRES"))
                    if not data.get("pagination",{}).get("next") :break
                    offset+=len(batch)
                else:raise ValueError("Legislative pagination cap")
                ids={(x["type"],x["number"]) for x in rows}
                if len(ids)!=len(rows):raise ValueError("Duplicate legislation")
                stats[kind]=len(rows)
                if kind=="sponsored":
                    # Conservative outcome flags: only the official latest-action wording.
                    law=[x for x in rows if re.search(r"\bBecame Public Law No:|\bBecame Private Law No:",x.get("latestAction",{}).get("text",""),re.I)]
                    passed=[x for x in rows if re.search(r"\bPassed (House|Senate)\b|\bAgreed to (in|by) (House|Senate)\b",x.get("latestAction",{}).get("text",""),re.I)]
                    stats["enacted"]=len(law);stats["latestPassage"]=len(passed)
                else:
                    # Small, clearly scoped sample of recent cosponsored measures.
                    cross=compared=0
                    for row in sorted(rows,key=lambda x:x.get("introducedDate",""),reverse=True)[:10]:
                        try:
                            detail=api(cache,f"bill-119-{row['type']}-{row['number']}.json",f"bill/119/{row['type'].lower()}/{row['number']}",{"format":"json"},True)["bill"]
                            if str(detail.get("number"))!=str(row["number"]) or detail.get("congress")!=119:continue
                            sponsor=detail.get("sponsors",[])
                            if len(sponsor)!=1 or sponsor[0].get("party") not in ("D","R"):continue
                            compared+=1;cross+=int(sponsor[0]["party"]!=party)
                        except Exception:continue
                    if compared:stats.update(crossParty=cross,crossPartySample=compared)
            member["legislative"]={"congress":119,**stats}
        except Exception as e:errors.append(slug+" legislative metrics "+type(e).__name__)
    return result,errors
def ptr_index(cache,roster,old):
    result=copy.deepcopy(old)
    for year in (2025,2026):
        p=base.fetch(cache,f"{year}FD.zip",f"https://disclosures-clerk.house.gov/public_disc/financial-pdfs/{year}FD.zip",limit=10_000_000)
        with zipfile.ZipFile(p) as z: rows=list(csv.DictReader(io.TextIOWrapper(z.open(f"{year}FD.txt"),encoding="utf-8-sig"),delimiter="\t"))
        if len(rows)<100:raise ValueError("Incomplete House filing index")
        for slug,_,_,_,district,*_ in roster:
            if district is None:continue
            first,last=base.HOUSE_NAMES[slug]; norm=lambda x:re.sub("[^a-z]","",x.lower())
            member=result["members"].setdefault(slug,{})
            found={x["id"]:x for x in member.get("ptrReports",[])}
            for row in rows:
                if row["StateDst"]!=f"WA{district:02}" or row["FilingType"]!="P" or norm(row["Last"])!=norm(last) or not norm(row["First"]).startswith(norm(first)):continue
                doc=row["DocID"]
                if not re.fullmatch(r"\d+",doc):raise ValueError("Invalid filing id")
                found[doc]={"id":doc,"filed":base.day(row["FilingDate"],"%m/%d/%Y"),"url":f"https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/{year}/{doc}.pdf"}
            member["ptrReports"]=sorted(found.values(),key=lambda x:(x["filed"],x["id"]),reverse=True)
    return result
def official_roll(cache,chamber,year,n,roster):
    ses=year-2024;targets={m[1]:m[0] for m in roster if m[4] is not None} if chamber=="house" else {base.SENATE_IDS[m[1]]:m[0] for m in roster if m[4] is None}
    if chamber=="house":
        url=f"https://clerk.house.gov/evs/{year}/roll{n:03}.xml"
        root=ET.parse(base.fetch(cache,f"h-{year}-{n}.xml",url,limit=2_000_000)).getroot();meta=root.find("vote-metadata")
        if base.required(meta,"congress")!="119" or int(base.required(meta,"rollcall-num"))!=n:raise ValueError("Wrong House vote")
        date=base.day(base.required(meta,"action-date"),"%d-%b-%Y")
        measure=(meta.findtext("legis-num") or "Roll call "+str(n)).strip();question=base.required(meta,"vote-question");title=(meta.findtext("vote-desc") or question).strip();outcome=base.required(meta,"vote-result")
        voters=[(x.find("legislator").get("name-id"),x.find("legislator").get("party"),base.required(x,"vote")) for x in root.findall("vote-data/recorded-vote") if x.find("legislator") is not None]
        url=f"https://clerk.house.gov/Votes/{year}{n:03}"
    else:
        prefix=f"https://www.senate.gov/legislative/LIS/roll_call_votes/vote119{ses}/vote_119_{ses}_{n:05}"
        root=ET.parse(base.fetch(cache,f"s-{year}-{n}.xml",prefix+".xml",limit=2_000_000)).getroot()
        if base.required(root,"congress")!="119" or base.required(root,"session")!=str(ses) or int(base.required(root,"vote_number"))!=n:raise ValueError("Wrong Senate vote")
        date=base.day(", ".join(base.required(root,"vote_date").split(",")[:2]).replace(",  ",", "),"%B %d, %Y")
        measure=(root.findtext("document/document_name") or "Roll call "+str(n)).strip();question=base.required(root,"question");title=(root.findtext("vote_title") or question).strip();outcome=base.required(root,"vote_result")
        voters=[(base.required(x,"lis_member_id"),base.required(x,"party"),base.required(x,"vote_cast")) for x in root.findall("members/member")]
        url=prefix+".htm"
    if not date.startswith(str(year)) or len(voters)<50:raise ValueError("Roll call incomplete")
    counts={"D":[0,0],"R":[0,0]}; votes={}
    for identity,party,raw in voters:
        v=base.VOTE_CHOICES.get(raw,raw)
        if party in counts and v in ("Yea","Nay"):counts[party][int(v=="Nay")]+=1
        if identity in targets:votes[targets[identity]]=v
    return {"year":year,"number":n,"date":date,"measure":measure,"title":title,"question":question,"outcome":outcome,"url":url,"votes":votes,"parties":counts}
def roll_archive(cache,roster,old,limit):
    result=copy.deepcopy(old);errors=[]
    for chamber in ("house","senate"):
        for year in (2026,2025):
            ses=year-2024
            prior_session=result["sessions"].get(f"{chamber}-{year}")
            if year == 2025 and prior_session and len(prior_session["rows"]) == prior_session["expected"]:
                continue
            if chamber=="house":
                p=base.fetch(cache,f"h-index-{year}.html",f"https://clerk.house.gov/evslegacy/{year}/index.asp",limit=10_000_000)
                nums=base.house_window(p.read_text(),year)
            else:
                p=base.fetch(cache,f"s-index-{year}.xml",f"https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_119_{ses}.xml",limit=10_000_000)
                nums=[int(v.findtext("vote_number")) for v in ET.parse(p).getroot().findall("votes/vote")]
            if not nums:raise ValueError("Empty roll call index")
            key=f"{chamber}-{year}";prior=result["sessions"].get(key,{"rows":[],"expected":0}); seen={x["number"]:x for x in prior["rows"]};maxnum=max(nums)
            if maxnum<prior["expected"]:raise ValueError("Roll count regressed")
            # Recheck recent votes for corrections, then fill older gaps. No
            # visitor government requests; never present a partial archive as complete.
            recent=range(max(1,maxnum-3),maxnum+1) if year==2026 else ()
            new=[n for n in range(maxnum,prior["expected"],-1) if n not in recent]
            missing=[n for n in range(prior["expected"],0,-1) if n not in seen and n not in recent][:limit]
            # Always prioritize new records, then bound historical downloads.
            work=list(recent)+new+missing
            print(f"{key}: checking {len(work)} records, {len(seen)}/{maxnum} archived",flush=True)
            with ThreadPoolExecutor(max_workers=1 if chamber=="senate" else 3) as pool:
                futures={n:pool.submit(official_roll,cache,chamber,year,n,roster) for n in work}
                for n,f in futures.items():
                    try:seen[n]=f.result()
                    except Exception as e:
                        reason=str(e) if isinstance(e,RuntimeError) else type(e).__name__
                        errors.append(f"{key} roll {n}: {reason}")
            result["sessions"][key]={"expected":maxnum,"rows":sorted(seen.values(),key=lambda x:x["number"],reverse=True)}
    return result,errors
def main():
    p=argparse.ArgumentParser();p.add_argument("--cache",type=Path);p.add_argument("--dry-run",action="store_true");p.add_argument("--weekly",action="store_true");p.add_argument("--bootstrap",action="store_true");p.add_argument("--local-seed",action="store_true");args=p.parse_args()
    roster=base.load("candidate-profiles.json")["members"];problems=[];report=[]
    with tempfile.TemporaryDirectory(prefix="tes-research-") as tmp:
        cache=args.cache or Path(tmp);cache.mkdir(exist_ok=True,parents=True)
        def run(label,name,fn):
            print("Checking",label,flush=True)
            old=base.load(name)
            try:
                new=fn(old)
                if isinstance(new,tuple):new,errors=new;problems.extend(errors)
                changed=new!=old
                if changed and not args.dry_run:base.save(name,old,new)
                report.append(label+": "+("verified changes" if changed else "no changes"))
            except Exception as e:problems.append(label+": "+type(e).__name__)
        dat="candidate-research.json"; votes="candidate-roll-archive.json"
        if not args.local_seed:
            run("Full term vote archive (incremental)",votes,lambda x:roll_archive(cache,roster,x,100 if args.bootstrap else 12))
        run("Historical finance",dat,lambda x:history(cache,roster,x,args.weekly or args.bootstrap))
        run("House PTR index",dat,lambda x:ptr_index(cache,roster,x))
        if not args.local_seed:
            if args.weekly or args.bootstrap or any(not base.load(dat).get("members",{}).get(m[0],{}).get("outside") or not base.load(dat).get("members",{}).get(m[0],{}).get("legislative") for m in roster):
                run("Outside spending and geography",dat,lambda x:influence(cache,roster,x))
                run("Legislative metrics and constituent contact",dat,lambda x:bill_stats(cache,roster,x))
    lines=["# Expanded profile data",*["- "+x for x in report],*["- ATTENTION: "+x for x in problems]]
    print("\n".join(lines))
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as f:f.write("\n".join(lines)+"\n")
    return int(bool(problems))
if __name__=="__main__":raise SystemExit(main())

"""Create a reviewed-extraction worklist from official House PDF text.
Run locally with pdftotext -layout output. The resulting records describe
bounded entries, NOT personal net worth or complete asset valuations.
Do not run this text extraction blindly as part of the scheduled data publish.
"""
import argparse,json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def dollars(s):return int(s.replace("$","").replace(",",""))
MONEY=r'\$[\d,]+'
def bands(lines):
    # Each value range must occur entirely within the reported value column.
    result=[];pending=None
    for line in lines:
        name,text=line
        if pending:
            m=re.match(r'\s*('+MONEY+r')\s*$',text)
            if m:
                result.append((pending[0],pending[1],dollars(m[1])));pending=None;continue
            pending=None
        full=re.match(r'\s*('+MONEY+r')\s*-\s*('+MONEY+r')\s*$',text)
        first=re.match(r'\s*('+MONEY+r')\s*-\s*$',text)
        if full:result.append((name,dollars(full[1]),dollars(full[2])))
        elif first:pending=(name,dollars(first[1]))
    return [x for x in result if 0<=x[1]<=x[2]]
def annual(text):
    asset=[];liability=[];kind=None;start=end=0
    for line in text.splitlines():
        if "Value of Asset" in line and "Income Type" in line:
            kind="asset";start=line.index("Value of Asset");end=line.index("Income Type");continue
        if "Owner Creditor" in line and "Amount of" in line:
            kind="liability";start=line.index("Amount of");end=999;continue
        if re.match(r'^S\s{4,}[B-G]:',line):kind=None
        if not kind:continue
        part=line[start:end].strip()
        if not part:continue
        name=re.split(r'\s{2,}',line[:start].strip())[0]
        if kind=="asset":asset.append((name,part))
        else:liability.append((name,part))
    a,b=bands(asset),bands(liability)
    def summary(rows):
        return {"count":len(rows),"low":sum(r[1] for r in rows),"high":sum(r[2] for r in rows)} if rows else None
    # Exclude account / trust container rows and require a named, individually
    # coded asset, to reduce risk of adding parent and child balances twice.
    a=[r for r in a if re.search(r"\[[A-Z]{2,4}\]",r[0]) and "⇒" not in r[0]]
    return {"assets":summary(a),"liabilities":summary(b),"major":[{"name":r[0],"low":r[1],"high":r[2]} for r in sorted(a,key=lambda r:-r[2])[:5]]}
def ptr(text):
    records=[]
    # Same-line stock type and transaction/date/range; wrapped or ambiguous
    # records are left unparsed for editorial review. Keep transaction dates,
    # which can predate the reporting year.
    pat=re.compile(r'^\s*(.*?)\s*\[ST\]\s+([PS E](?:\s*\(partial\))?)\s+(\d{1,2}/\d{1,2}/\d{4})\s+(\d{1,2}/\d{1,2}/\d{4})\s+('+MONEY+r')\s*-\s*('+MONEY+r')',re.I)
    for line in text.splitlines():
        m=pat.match(line)
        if not m:continue
        name=re.sub(r'^\s*(?:\d+\s+)?(?:SP|JT|DC)\s+','',m[1]).strip()
        if not name:continue
        action={"P":"Purchase","S":"Sale","E":"Exchange"}.get(m[2].strip()[0].upper())
        if not action:continue
        d=__import__("datetime").datetime.strptime(m[3],"%m/%d/%Y").date().isoformat()
        lo,hi=dollars(m[5]),dollars(m[6])
        if lo<=hi:records.append({"asset":name,"action":action,"date":d,"low":lo,"high":hi})
    return records
def main():
    p=argparse.ArgumentParser();p.add_argument("--annual",type=Path,required=True);p.add_argument("--ptr",type=Path,required=True);args=p.parse_args()
    stocks=json.loads((ROOT/"content/candidate-stock-disclosures.json").read_text())["members"]
    research=json.loads((ROOT/"content/candidate-research.json").read_text())["members"]
    result={"members":{}}
    for slug,stock in stocks.items():
        member={}; source=stock["source"]
        if "disclosures-clerk.house.gov" in source:
            id=source.rsplit("/",1)[-1].split(".")[0];path=args.annual/(id+".txt")
            if path.exists():
                values=annual(path.read_text())
                if values["assets"] or values["liabilities"]:
                    member["annual"]={"year":stock["year"],"filed":stock["filed"],"source":source,**values}
        transactions=[]
        for report in research.get(slug,{}).get("ptrReports",[]):
            path=args.ptr/(report["id"]+".txt")
            if path.exists():
                for rec in ptr(path.read_text()):transactions.append({**rec,"filed":report["filed"],"source":report["url"]})
        if transactions:member["transactions"]=sorted(transactions,key=lambda x:(x["date"],x["filed"]),reverse=True)
        if member:result["members"][slug]=member
    (ROOT/"content/candidate-disclosure-research.json").write_text(json.dumps(result,indent=2)+"\n")
if __name__=="__main__":main()

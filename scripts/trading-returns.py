"""Produce indexed, historical return series for an educational replay."""
import sys, json, math, datetime as dt
from pathlib import Path
import pyarrow.parquet as pq
src=pq.ParquetFile(sys.argv[1])
print(src.schema.names,flush=True)
prices={}
for batch in src.iter_batches(columns=['date','ticker','adj_close']):
    for d,t,v in zip(*(col.to_pylist() for col in batch.columns)):
        date=str(d)[:10]
        if not '2025-01-01'<=date<='2026-12-24' or not v or v<=0 or not math.isfinite(v):continue
        if not t.isascii() or not t.replace('.','').replace('-','').isalpha():continue
        prices.setdefault(t,{})[date]=v
dates=sorted(prices['SPY'])
print(len(prices),len(dates),dates[0],dates[-1])
assert len(dates)>300 and dates[-1]>'2026-04-01'
# A common history and consistent benchmark dates. No raw quotes.
series={}
for t,p in prices.items():
    if not all(d in p for d in dates):continue
    a=[round(100*p[d]/p[dates[0]],3) for d in dates]
    if any(not .4<x/y<2.5 for x,y in zip(a[1:],a)):continue
    series[t]=a
assert 'SPY' in series and len(series)>200
print(len(series))
Path('public/trade-indexed.json').write_text(json.dumps(dict(dates=dates,series=series),separators=(',',':')))

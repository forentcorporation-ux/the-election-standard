"""Generate lightweight, static constituent maps from official Census files.

Usage: python scripts/prepare-congressional-district-geometry.py CD119.zip WA_places.txt
Source downloads are recorded in the output. The 119th Congress boundary file
contains CD119FP, not the Washington state legislative district identifiers.
No geometry downloads or GIS dependencies are needed at site build/runtime.
"""
import argparse, csv, json, math, re, struct, zipfile
from pathlib import Path

CD_SOURCE = "https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_cd119_500k.zip"
PLACE_SOURCE = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_gaz_place_53.txt"
# Prefer familiar regional landmarks; only include a Census representative
# point if it is actually inside the selected district's land geometry.
PLACES = ["Bellingham", "Anacortes", "Mount Vernon", "Everett", "Friday Harbor", "Oak Harbor",
          "Bellevue", "Redmond", "Kirkland", "Bothell", "Snohomish", "Vancouver", "Longview",
          "Chehalis", "Centralia", "Goldendale", "Yakima", "Richland", "Pasco", "Kennewick",
          "Moses Lake", "Omak", "Spokane", "Colville", "Pullman", "Walla Walla",
          "Port Angeles", "Port Townsend", "Bremerton", "Tacoma", "Aberdeen", "Shelton",
          "Seattle", "Shoreline", "Edmonds", "Burien", "Issaquah", "Wenatchee", "Ellensburg",
          "Sammamish", "Auburn", "Kent", "Renton", "Tukwila", "Federal Way",
          "Olympia", "Lacey", "Lakewood", "Puyallup", "DuPont", "Gig Harbor", "Bainbridge Island",
          "Mercer Island", "Leavenworth", "North Bend", "Enumclaw", "Stevenson", "Washougal",
          "Lynden", "Ferndale", "Sultan", "Marysville", "Lynnwood", "Des Moines", "SeaTac",
          "Tumwater", "Yelm", "Sumner", "Fife", "Milton", "Mountlake Terrace", "Woodinville",
          "Spokane Valley", "Clarkston", "Sunnyside", "Toppenish", "Sequim", "Forks", "Poulsbo",
          "Duvall", "Carnation", "Kenmore", "Lake Forest Park", "Normandy Park", "Newcastle"]
STATE_LABELS = ["Bellingham","Seattle","Olympia","Vancouver","Yakima","Wenatchee","Spokane","Walla Walla","Port Angeles","Richland"]

def read_dbf(data):
    count, header, size = struct.unpack_from("<IHH", data, 4)
    fields = [(data[i:i+11].split(b"\0")[0].decode(), data[i+16]) for i in range(32, header-1, 32)]
    for idx in range(count):
        row, start, result = data[header+idx*size:header+(idx+1)*size], 1, {}
        for k, length in fields:
            result[k] = row[start:start+length].decode("utf-8").strip()
            start += length
        yield result

def shapefile(path):
    with zipfile.ZipFile(path) as z:
        dbf = list(read_dbf(z.read(next(n for n in z.namelist() if n.endswith(".dbf")))))
        shp = z.read(next(n for n in z.namelist() if n.endswith(".shp")))
    at, result = 100, {}
    for item in dbf:
        _, words = struct.unpack_from(">II", shp, at)
        record = shp[at+8:at+8+words*2]
        at += 8+words*2
        if item["STATEFP"] != "53": continue
        assert item["CDSESSN"] == "119" and item["GEOID"] == "53"+item["CD119FP"]
        assert struct.unpack_from("<i",record)[0] == 5
        part_count, point_count = struct.unpack_from("<ii", record, 36)
        parts = list(struct.unpack_from("<"+"i"*part_count,record,44))+[point_count]
        points = list(struct.iter_unpack("<dd",record[44+4*part_count:44+4*part_count+16*point_count]))
        result[str(int(item["CD119FP"]))] = [points[a:b] for a,b in zip(parts,parts[1:]) if b-a>=4]
    assert set(result) == {str(i) for i in range(1,11)}, "Not WA's ten U.S. House districts"
    return result

def inside(point,rings):
    x,y=point; answer=False
    for ring in rings:
        for (a,b),(c,d) in zip(ring,ring[1:]+ring[:1]):
            if (b>y)!=(d>y) and x<(c-a)*(y-b)/(d-b)+a:answer=not answer
    return answer

def main():
    p=argparse.ArgumentParser();p.add_argument("boundaries",type=Path);p.add_argument("places",type=Path);p.add_argument("--output",type=Path,default=Path("content/candidate-congressional-geography.json"));a=p.parse_args()
    raw=shapefile(a.boundaries)
    # Local equirectangular projection at Washington's latitude, shared across
    # all maps to retain geographic proportions. North is up.
    factor=math.cos(math.radians(47.5))
    allpts=[(x,y) for rings in raw.values() for ring in rings for x,y in ring]
    lon0=min(x for x,y in allpts);lat0=max(y for x,y in allpts)
    scale=1000/((max(x for x,y in allpts)-lon0)*factor)
    def project(p):return (round((p[0]-lon0)*factor*scale,2),round((lat0-p[1])*scale,2))
    def bounds(rings):
        points=[project(p) for ring in rings for p in ring]
        return [min(x for x,y in points),min(y for x,y in points),max(x for x,y in points),max(y for x,y in points)]
    def simplify(points,tolerance):
        if len(points)<3:return points
        (ax,ay),(bx,by)=points[0],points[-1]
        dx,dy=bx-ax,by-ay; denom=dx*dx+dy*dy
        def distance(pt):
            x,y=pt;t=max(0,min(1,((x-ax)*dx+(y-ay)*dy)/denom)) if denom else 0
            return (x-ax-t*dx)**2+(y-ay-t*dy)**2
        idx=max(range(1,len(points)-1),key=lambda i:distance(points[i]))
        if distance(points[idx])<=tolerance*tolerance:return [points[0],points[-1]]
        return simplify(points[:idx+1],tolerance)[:-1]+simplify(points[idx:],tolerance)
    def path(rings,tolerance=0):
        paths=[]
        for ring in rings:
            points=list(map(project,ring))
            if tolerance:
                points=simplify(points,tolerance)
                if len(set(points))<3:continue
            paths.append("M"+"L".join(f"{x:g},{y:g}" for x,y in points)+"Z")
        return "".join(paths)
    locations={}
    with a.places.open(encoding="utf-8-sig") as f:
        for row in csv.DictReader(f,delimiter="\t"):
            row={k.strip():v.strip() for k,v in row.items()}
            if row["USPS"]!="WA":continue
            name=re.sub(r" (city|town|CDP)$","",row["NAME"])
            if name in PLACES or name in STATE_LABELS:locations[name]=(float(row["INTPTLONG"]),float(row["INTPTLAT"]))
    def labels(names,rings):
        return [{"name":n,"position":project(locations[n])} for n in names if n in locations and inside(locations[n],rings)]
    districts={k:{"geoid":"53"+k.zfill(2),"path":path(rings,0.12),"contextPath":path(rings,1.0),"bounds":bounds(rings),"places":labels(PLACES,rings)} for k,rings in sorted(raw.items(),key=lambda item:int(item[0]))}
    allrings=[r for rings in raw.values() for r in rings]
    out={"state":"WA","congress":119,"vintage":2024,"source":CD_SOURCE,"placeSource":PLACE_SOURCE,"bounds":bounds(allrings),"places":labels(STATE_LABELS,allrings),"districts":districts}
    a.output.write_text(json.dumps(out,separators=(",",":"))+"\n")
    for k,d in districts.items():print(k,d["geoid"],[v["name"] for v in d["places"]])
if __name__=="__main__":main()

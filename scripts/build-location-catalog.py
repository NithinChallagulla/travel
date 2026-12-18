import argparse,json,gzip,zipfile,unicodedata,re
from pathlib import Path
parser=argparse.ArgumentParser()
parser.add_argument("--airports",required=True,type=Path)
parser.add_argument("--india",required=True,type=Path)
parser.add_argument("--admin",required=True,type=Path)
args=parser.parse_args()
air={}
for a in json.loads(args.airports.read_text(encoding="utf8")).values():
 code=a.get("iata",""); tz=a.get("tz","")
 if not re.fullmatch("[A-Z]{3}",code or "") or not tz or tz in ("\\N","UTC-00:00") or not a.get("name"): continue
 if code not in air: air[code]=[a["name"],a.get("city",""),a.get("country",""),a["lat"],a["lon"],tz]
states={}
for line in args.admin.read_text(encoding="utf8").splitlines():
 r=line.split("\t")
 if len(r)>1 and r[0].startswith("IN."): states[r[0][3:]]=r[1]
india={}
with zipfile.ZipFile(args.india) as z:
 for line in z.open("IN.txt"):
  r=line.decode("utf8").rstrip("\n").split("\t")
  if len(r)<19 or r[6]!="P": continue
  try: lat,lon,pop=float(r[4]),float(r[5]),int(r[14] or 0)
  except ValueError: continue
  india[r[0]]=[r[1],r[2],lat,lon,states.get(r[10],r[10]),pop]
Path("data").mkdir(exist_ok=True)
for name,data in [("airports",air),("india-places",india)]:
 with gzip.open("data/"+name+".json.gz","wt",encoding="utf8",compresslevel=9) as f: json.dump(data,f,separators=(",",":"),ensure_ascii=False)
 print(name,len(data),Path("data/"+name+".json.gz").stat().st_size)

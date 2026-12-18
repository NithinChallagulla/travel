import {unzipSync,strFromU8} from "fflate";
import {parse} from "csv-parse/sync";
import {mkdir,writeFile,readFile} from "node:fs/promises";
import {places,distance,type Place} from "../lib/travel";
import type {Feed} from "../lib/flix";

// Opt in only after confirming permission to use the publisher's timetable.
const output="data/flix.generated.json";
await mkdir("data",{recursive:true});
if(process.env.FLIX_GTFS_ENABLED!=="true"&&!process.env.FLIX_GTFS_FILE) {
  await writeFile(output,JSON.stringify({timezone:"UTC",stops:{},services:{},trips:[]}));
  console.log("FlixBus feed disabled; set FLIX_GTFS_ENABLED=true to import.");
  process.exit(0);
}
const response=process.env.FLIX_GTFS_FILE?null:await fetch(
  "https://gtfs.gis.flix.tech/gtfs_generic_india.zip",{signal:AbortSignal.timeout(60000)});
if(response&&!response.ok)throw Error("FlixBus feed download failed: "+response.status);
const bytes=process.env.FLIX_GTFS_FILE?await readFile(process.env.FLIX_GTFS_FILE):new Uint8Array(await response!.arrayBuffer());
const files=unzipSync(bytes,{filter:f=>["agency.txt","stops.txt","trips.txt","stop_times.txt","calendar.txt","calendar_dates.txt"].includes(f.name)});
function rows(name:string):Record<string,string>[] {
  if(!files[name])return [];
  // The publisher uses CRCRLF line endings.
  const content=strFromU8(files[name]).replace(/\r+\n/g,"\n");
  return parse(content,{columns:true,skip_empty_lines:true,relax_column_count:true,bom:true}) as Record<string,string>[];
}
const timezone=rows("agency.txt")[0]?.agency_timezone??"UTC";
// This importer currently handles the publisher's UTC feed.
if(timezone!=="UTC"&&timezone!=="Etc/UTC")throw Error("Unsupported GTFS timezone: "+timezone);
const cities=places.filter(p=>p.country==="India"&&p.kind==="City");
const stops:Feed["stops"]={};
const cityByStop=new Map<string,string>();
for(const s of rows("stops.txt")) {
  const lat=Number(s.stop_lat),lng=Number(s.stop_lon);
  if(!s.stop_lat||!s.stop_lon||!Number.isFinite(lat)||!Number.isFinite(lng))continue;
  const p:Place={id:"flix:"+s.stop_id,name:s.stop_name.slice(0,200),country:"India",kind:"Station",lat,lng,zone:"Asia/Kolkata"};
  const nearest=cities.map(c=>({c,d:distance(c,p)})).sort((a,b)=>a.d-b.d)[0];
  if(!nearest||nearest.d>22)continue;
  stops[s.stop_id]=p;cityByStop.set(s.stop_id,nearest.c.id);
}
const tripsById=new Map(rows("trips.txt").map(t=>[t.trip_id,{service:t.service_id,stops:[] as Feed["trips"][number]["stops"]}]));
function seconds(s:string) {
  const m=s?.match(/^(\d{1,2}):([0-5]\d):([0-5]\d)$/);
  return m?Number(m[1])*3600+Number(m[2])*60+Number(m[3]):null;
}
for(const s of rows("stop_times.txt")) {
  const trip=tripsById.get(s.trip_id),arrival=seconds(s.arrival_time),departure=seconds(s.departure_time);
  if(!trip||!cityByStop.has(s.stop_id)||arrival===null||departure===null)continue;
  trip.stops.push({id:s.stop_id,city:cityByStop.get(s.stop_id)!,arrival,departure,
    sequence:Number(s.stop_sequence),pickup:!s.pickup_type||s.pickup_type==="0",dropoff:!s.drop_off_type||s.drop_off_type==="0"});
}
const trips=[...tripsById.values()].filter(t=>new Set(t.stops.map(s=>s.city)).size>=2);
for(const t of trips)t.stops.sort((a,b)=>a.sequence-b.sequence);
const used=new Set(trips.map(t=>t.service));
const services:Feed["services"]={};
for(const s of rows("calendar.txt"))if(used.has(s.service_id))services[s.service_id]={
  start:s.start_date,end:s.end_date,days:["sunday","monday","tuesday","wednesday","thursday","friday","saturday"].map(k=>s[k]==="1"),exceptions:{}};
for(const s of rows("calendar_dates.txt"))if(used.has(s.service_id)) {
  services[s.service_id]??={start:"",end:"",days:[],exceptions:{}};
  services[s.service_id].exceptions[s.date]=s.exception_type==="1";
}
const usedStops=new Set(trips.flatMap(t=>t.stops.map(s=>s.id)));
for(const id of Object.keys(stops))if(!usedStops.has(id))delete stops[id];
await writeFile(output,JSON.stringify({timezone,stops,services,trips} satisfies Feed));
console.log("Imported FlixBus India timetable:",trips.length,"trips near supported cities.");

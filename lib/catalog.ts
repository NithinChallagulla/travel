import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {gunzip} from "node:zlib";
import {promisify} from "node:util";
import {byId,type Place} from "./travel";
import {tboBusCities,type City} from "./tbo";
const unzip=promisify(gunzip);
const normalize=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x00-\x7F]/g,"").toLowerCase().trim().replace(/\s+/g," ");
async function readCatalog<T>(name:string):Promise<T> {
  return JSON.parse((await unzip(await readFile(join(process.cwd(),"data",name+".json.gz")))).toString("utf8")) as T;
}
type AirportRow=[string,string,string,number,number,string];
let airportsPromise:Promise<Record<string,Place>>|undefined;
function airports() {
  return airportsPromise??=readCatalog<Record<string,AirportRow>>("airports").then(rows=>{
    const names=new Intl.DisplayNames(["en"],{type:"region"}),out:Record<string,Place>={};
    for(const [code,[name,city,country,lat,lng,zone]] of Object.entries(rows)) {
      try {new Intl.DateTimeFormat("en",{timeZone:zone});} catch {continue;}
      if(!Number.isFinite(lat)||!Number.isFinite(lng)||!/^[A-Z]{2}$/.test(country))continue;
      const id="airport:"+code;
      out[id]={id,name:((city?city+" · ":"")+name+" ("+code+")").slice(0,200),country:names.of(country)??country,
        kind:"Airport",lat,lng,zone};
    }
    return out;
  });
}
type IndiaRow=[string,string,number,number,string,number];
let indiaPromise:Promise<Record<string,IndiaRow>>|undefined;
function india() {return indiaPromise??=readCatalog("india-places");}
function geoPlace(id:string,row:IndiaRow):Place {
  return {id:"geo:"+id,name:(row[0]+(row[4]?" · "+row[4]:"")).slice(0,200),
    country:"India",kind:"City",lat:row[2],lng:row[3],zone:"Asia/Kolkata"};
}
type NameIndex=Array<[string,string]>;
let indexPromise:Promise<NameIndex>|undefined;
function indiaIndex() {
  return indexPromise??=india().then(rows=>{
    const index:NameIndex=[];
    for(const [id,row] of Object.entries(rows)) {
      const key=normalize(row[1]||row[0]);
      if(key)index.push([key,id]);
    }
    return index.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:rows[b[1]][5]-rows[a[1]][5]);
  });
}
function lowerBound(index:NameIndex,key:string) {
  let lo=0,hi=index.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(index[mid][0]<key)lo=mid+1;else hi=mid;}
  return lo;
}
let busIndex:{cities:City[];places:Record<string,Place>}|undefined;
async function busPlaces(ip?:string) {
  if(!ip)return {};
  const cities=await tboBusCities(ip);
  if(!cities.length)return {};
  if(busIndex?.cities===cities)return busIndex.places;
  const rows=await india(),index=await indiaIndex(),out:Record<string,Place>={};
  for(const c of cities) {
    if(!Number.isSafeInteger(c.CityId)||typeof c.CityName!=="string")continue;
    const key=normalize(c.CityName).replace(/\s*\([^)]*\)\s*$/,"");
    const hit=index[lowerBound(index,key)];
    if(!hit||hit[0]!==key)continue;
    const row=rows[hit[1]],id="bus:"+c.CityId;
    out[id]={id,name:c.CityName.slice(0,200),country:"India",kind:"City",lat:row[2],lng:row[3],zone:"Asia/Kolkata"};
  }
  busIndex={cities,places:out};return out;
}
export function registerPlaces(list:Place[]) {
  for(const p of list)if(/^(airport:[A-Z]{3}|bus:\d+|geo:\d+)$/.test(p.id))byId[p.id]=p;
}
export async function resolvePlaces(ids:string[],ip?:string) {
  ids=ids.filter(id=>/^(airport:[A-Z]{3}|bus:\d+|geo:\d+)$/.test(id));
  const air=ids.some(id=>id.startsWith("airport:"))?await airports():{};
  const buses=ids.some(id=>id.startsWith("bus:"))?await busPlaces(ip):{};
  const geo=ids.some(id=>id.startsWith("geo:"))?await india():{};
  const list=ids.map(id=>{
    if(id.startsWith("geo:")&&Object.hasOwn(geo,id.slice(4)))return geoPlace(id.slice(4),geo[id.slice(4)]);
    return air[id]??buses[id];
  }).filter((p):p is Place=>!!p);
  registerPlaces(list);return list;
}
export async function supplierBusId(id:string,ip:string) {
  if(/^bus:\d+$/.test(id))return Number(id.slice(4));
  if(!/^geo:\d+$/.test(id))return undefined;
  const rows=await india(),row=rows[id.slice(4)];
  if(!row)return undefined;
  const key=normalize(row[1]||row[0]),index=await indiaIndex(),pos=lowerBound(index,key);
  const ambiguous=index[pos]?.[0]===key&&index[pos+1]?.[0]===key;
  const cities=await tboBusCities(ip);
  const matches=cities.filter(c=>typeof c.CityName==="string"&&
    normalize(c.CityName).replace(/\s*\([^)]*\)\s*$/,"")===key&&
    (!ambiguous||!!row[4]&&normalize(c.CityName).includes(normalize(row[4]))));
  return matches.length===1&&Number.isSafeInteger(matches[0].CityId)?matches[0].CityId:undefined;
}
export async function searchPlaces(query:string,kind:"bus"|"flight",ip?:string) {
  const q=normalize(query);
  if(q.length<2)return [];
  const all=Object.values(kind==="flight"?await airports():await busPlaces(ip).catch(()=>({} as Record<string,Place>)));
  const rank=(p:Place)=>{
    const name=normalize(p.name),id=p.id.toLowerCase();
    return name.startsWith(q)||id.split(":")[1]===q?0:name.includes(q)?1:2;
  };
  const found=all.map(p=>({p,rank:rank(p)})).filter(x=>x.rank<2)
    .sort((a,b)=>a.rank-b.rank||a.p.name.localeCompare(b.p.name)).slice(0,15).map(x=>x.p);
  if(kind==="bus"&&found.length<15) {
    const [rows,index]=await Promise.all([india(),indiaIndex()]);
    const [name,state]=q.split(/,|·/).map(s=>s.trim());
    const pos=lowerBound(index,name);
    for(let i=pos;i<index.length&&index[i][0].startsWith(name)&&found.length<15;i++) {
      const row=rows[index[i][1]];
      if(state&&!normalize(row[4]).includes(state))continue;
      found.push(geoPlace(index[i][1],row));
    }
  }
  registerPlaces(found);return found;
}
export async function airportByCode(code:string) {
  return (await airports())["airport:"+code];
}

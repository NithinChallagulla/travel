export type Mode = "Flight" | "Train" | "Bus" | "Metro" | "Ferry" | "Taxi" | "Car" | "Walk" | "Cycle";
export type Place = { id:string; name:string; country:string; kind:"City"|"Airport"|"Station"|"Port"; lat:number; lng:number; zone:string };
const place = (id:string,name:string,country:string,kind:Place["kind"],lat:number,lng:number,zone:string):Place => ({id,name,country,kind,lat,lng,zone});
export const places:Place[] = [
  place("vijayawada","Vijayawada","India","City",16.5062,80.6480,"Asia/Kolkata"),
  place("vga","Vijayawada Airport","India","Airport",16.5304,80.7968,"Asia/Kolkata"),
  place("new-delhi","New Delhi","India","City",28.6139,77.2090,"Asia/Kolkata"),
  place("del","Delhi Airport","India","Airport",28.5562,77.1000,"Asia/Kolkata"),
  place("hyderabad","Hyderabad","India","City",17.3850,78.4867,"Asia/Kolkata"),
  place("hyd","Hyderabad Airport","India","Airport",17.2403,78.4294,"Asia/Kolkata"),
  place("bengaluru","Bengaluru","India","City",12.9716,77.5946,"Asia/Kolkata"),
  place("mumbai","Mumbai","India","City",19.076,72.8777,"Asia/Kolkata"),
  place("bom","Mumbai Airport","India","Airport",19.0896,72.8656,"Asia/Kolkata"),
  place("goa","Goa","India","City",15.2993,74.1240,"Asia/Kolkata"),
  place("chennai","Chennai","India","City",13.0827,80.2707,"Asia/Kolkata"),
  place("kochi","Kochi","India","City",9.9312,76.2673,"Asia/Kolkata"),
  place("kochi-port","Fort Kochi Ferry Terminal","India","Port",9.9658,76.2426,"Asia/Kolkata"),
  place("ernakulam","Ernakulam Station","India","Station",9.9685,76.2910,"Asia/Kolkata"),
  place("jaipur","Jaipur","India","City",26.9124,75.7873,"Asia/Kolkata"),
  place("agra","Agra","India","City",27.1767,78.0081,"Asia/Kolkata"),
  place("kolkata","Kolkata","India","City",22.5726,88.3639,"Asia/Kolkata"),
  place("singapore","Singapore","Singapore","City",1.3521,103.8198,"Asia/Singapore"),
  place("sin","Singapore Changi Airport","Singapore","Airport",1.3644,103.9915,"Asia/Singapore"),
  place("dubai","Dubai","UAE","City",25.2048,55.2708,"Asia/Dubai"),
  place("dxb","Dubai Airport","UAE","Airport",25.2532,55.3657,"Asia/Dubai"),
  place("paris","Paris","France","City",48.8566,2.3522,"Europe/Paris"),
  place("cdg","Paris Charles de Gaulle","France","Airport",49.0097,2.5479,"Europe/Paris"),
  place("london","London","UK","City",51.5072,-0.1276,"Europe/London"),
  place("london-kings-cross","King’s Cross Station","UK","Station",51.5308,-0.1238,"Europe/London"),
  place("london-victoria","Victoria Station","UK","Station",51.4952,-0.1441,"Europe/London"),
  place("london-waterloo","Waterloo Station","UK","Station",51.5031,-0.1132,"Europe/London"),
  place("london-paddington","Paddington Station","UK","Station",51.5154,-0.1755,"Europe/London"),
  place("london-bridge","London Bridge Station","UK","Station",51.5055,-0.0865,"Europe/London"),
  place("heathrow","Heathrow Airport","UK","Airport",51.4700,-0.4543,"Europe/London"),
  place("rome","Rome","Italy","City",41.9028,12.4964,"Europe/Rome"),
];
export const modes:Mode[] = ["Flight","Train","Bus","Metro","Ferry","Taxi","Car","Walk","Cycle"];
export const byId = Object.fromEntries(places.map(p=>[p.id,p])) as Record<string,Place>;
export type Edge = { from:string; to:string; mode:Mode; minutes:number; fare:number; departure:number; provider:string; co2:number };
export function distance(a:Place,b:Place) {
  const rad=(n:number)=>n*Math.PI/180, dlat=rad(b.lat-a.lat), dlng=rad(b.lng-a.lng);
  const h=Math.sin(dlat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dlng/2)**2;
  return 6371*2*Math.asin(Math.min(1,Math.sqrt(h)));
}
const formatters=new Map<string,Intl.DateTimeFormat>();
export function localParts(ms:number,zone:string) {
  let formatter=formatters.get(zone);
  if(!formatter) {
    formatter=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
    formatters.set(zone,formatter);
  }
  const parts=formatter.formatToParts(new Date(ms));
  const n=(key:string)=>Number(parts.find(p=>p.type===key)?.value);
  return [n("year"),n("month"),n("day"),n("hour"),n("minute")];
}
export function localToUtc(day:string,minutes:number,zone:string) {
  const [y,m,d]=day.split("-").map(Number);
  const target=Date.UTC(y,m-1,d,0,minutes);
  let guess=target;
  for(let i=0;i<3;i++) {
    const [yy,mm,dd,hh,min]=localParts(guess,zone);
    guess+=target-Date.UTC(yy,mm-1,dd,hh,min);
  }
  return guess;
}
export function localDay(ms:number,zone:string) {
  const [y,m,d]=localParts(ms,zone);
  return `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
}
export type Segment = Edge & { depart:number; arrive:number; km:number; fromPlace?:Place; toPlace?:Place };
export type Journey = { id:string; segments:Segment[]; cost:number; duration:number; wait:number; km:number; transfers:number; co2:number; depart:number; arrive:number; dataType:"demo"|"operator"; source?:"tfl"|"flix"|"tbo"; nativeFare?:{amount:number;currency:"GBP"}; priceKnown?:boolean; liveDetails?:{seats?:number;description:string;boarding?:string[];dropping?:string[]} };
export function segmentPlace(s:Segment,side:"from"|"to"):Place {
  return (side==="from"?s.fromPlace:s.toPlace)??byId[s[side]];
}
export type Search = {origin:string; destination:string; date:string; maxTransfers?:number; budget?:number; maxDuration?:number; modes?:Mode[]; sort?:"best"|"cheapest"|"fastest"|"direct"; passengers?:number; departAfter?:number; arriveBefore?:number};

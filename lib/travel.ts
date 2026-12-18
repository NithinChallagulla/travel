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
// Illustrative daily services. Fares are synthetic INR values, never live quotes.
const routes:Array<[string,string,Mode,number,number,number,string,number]> = [
  ["vijayawada","new-delhi","Train",1560,1450,510,"Rail demo",42],
  ["vijayawada","hyderabad","Train",270,380,390,"Rail demo",12],
  ["vijayawada","hyderabad","Bus",300,520,480,"Bus demo",18],
  ["vijayawada","chennai","Train",390,580,420,"Rail demo",20],
  ["vijayawada","vga","Taxi",35,450,0,"Local demo",4],
  ["hyderabad","hyd","Taxi",45,650,0,"Local demo",6],
  ["vga","del","Flight",125,5200,620,"Air demo",160],
  ["hyd","del","Flight",130,4600,540,"Air demo",170],
  ["del","new-delhi","Metro",40,70,360,"Metro demo",3],
  ["del","new-delhi","Taxi",35,750,0,"Local demo",7],
  ["new-delhi","jaipur","Train",270,420,450,"Rail demo",10],
  ["new-delhi","jaipur","Bus",330,650,510,"Bus demo",18],
  ["new-delhi","agra","Train",120,320,480,"Rail demo",8],
  ["agra","jaipur","Bus",250,450,570,"Bus demo",14],
  ["hyderabad","bengaluru","Train",720,690,480,"Rail demo",24],
  ["hyderabad","mumbai","Bus",780,1100,480,"Bus demo",40],
  ["bengaluru","goa","Bus",660,1000,540,"Bus demo",32],
  ["mumbai","bom","Metro",35,60,360,"Metro demo",3],
  ["mumbai","goa","Train",660,850,420,"Rail demo",26],
  ["chennai","bengaluru","Train",330,470,480,"Rail demo",15],
  ["chennai","kochi","Train",720,780,510,"Rail demo",27],
  ["kochi","ernakulam","Walk",20,0,0,"Local demo",0],
  ["ernakulam","kochi-port","Bus",35,25,480,"Bus demo",2],
  ["kochi","kochi-port","Ferry",25,20,540,"Ferry demo",2],
  ["kochi","kochi-port","Cycle",40,80,0,"Local demo",0],
  ["mumbai","bom","Car",45,1200,0,"Rental demo",8],
  ["new-delhi","kolkata","Train",1020,1050,960,"Rail demo",32],
  ["bom","dxb","Flight",190,12500,720,"Air demo",320],
  ["del","dxb","Flight",210,11900,600,"Air demo",340],
  ["dxb","dubai","Metro",30,90,360,"Metro demo",3],
  ["dxb","sin","Flight",420,27000,660,"Air demo",610],
  ["sin","singapore","Metro",40,130,360,"Metro demo",3],
  ["dxb","cdg","Flight",440,32000,720,"Air demo",690],
  ["cdg","paris","Train",40,1100,360,"Rail demo",5],
  ["paris","london","Train",145,8500,540,"Rail demo",12],
  ["paris","rome","Flight",120,9500,600,"Air demo",145],
  ["london","rome","Flight",150,11000,570,"Air demo",165],
];
export const edges:Edge[] = routes.flatMap(([from,to,mode,minutes,fare,departure,provider,co2])=>[
  {from,to,mode,minutes,fare,departure,provider,co2},
  {from:to,to:from,mode,minutes,fare,departure:mode==="Taxi"||mode==="Walk"||mode==="Cycle"?0:(departure+180)%1440,provider,co2}
]);
export function distance(a:Place,b:Place) {
  const rad=(n:number)=>n*Math.PI/180, dlat=rad(b.lat-a.lat), dlng=rad(b.lng-a.lng);
  const h=Math.sin(dlat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dlng/2)**2;
  return 6371*2*Math.asin(Math.min(1,Math.sqrt(h)));
}
export function localParts(ms:number,zone:string) {
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(ms));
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
export function searchJourneys(q:Search, services:Edge[]=edges):Journey[] {
  if(!byId[q.origin]||!byId[q.destination]||q.origin===q.destination) return [];
  const maxLegs=Math.min(4,Math.max(1,(q.maxTransfers??2)+1)), results:Journey[]=[];
  const start=localToUtc(q.date, q.departAfter??0, byId[q.origin].zone);
  const allowed=q.modes?.length ? new Set(q.modes) : null;
  const visit=(at:string,earliest:number,path:Segment[],seen:Set<string>)=>{
    if(path.length>=maxLegs) return;
    for(const edge of services.filter(e=>e.from===at)) {
      if(seen.has(edge.to)|| (allowed && !allowed.has(edge.mode))) continue;
      const zone=byId[at].zone;
      const flexible=["Taxi","Car","Walk","Cycle"].includes(edge.mode);
      const buffer=path.length ? (edge.mode==="Flight"?90:25)*60000 : 0;
      const ready=earliest+buffer;
      let depart=flexible ? ready : localToUtc(localDay(ready,zone),edge.departure,zone);
      if(depart<ready) {
        const nextDay=localDay(ready+26*3600000,zone);
        depart=localToUtc(nextDay,edge.departure,zone);
      }
      if(!path.length && localDay(depart,zone)!==q.date) continue;
      const flexibleStart=path.length===1 && ["Taxi","Car","Walk","Cycle"].includes(path[0].mode);
      if(depart-ready>12*3600000 && path.length && !flexibleStart) continue;
      const arrive=depart+edge.minutes*60000;
      const segment:Segment={...edge,depart,arrive,km:Math.round(distance(byId[at],byId[edge.to]))};
      const next=[...path,segment];
      if(flexibleStart) {
        const first=path[0], shifted=depart-buffer-first.minutes*60000;
        if(shifted>=start && localDay(shifted,byId[first.from].zone)===q.date)
          next[0]={...first,depart:shifted,arrive:shifted+first.minutes*60000};
      }
      if(edge.to===q.destination) {
        const cost=next.reduce((s,e)=>s+e.fare,0)*(q.passengers??1);
        const duration=Math.round((arrive-next[0].depart)/60000);
        if((q.budget && cost>q.budget)||(q.maxDuration && duration>q.maxDuration)) continue;
        if(q.arriveBefore!==undefined && localParts(arrive,byId[edge.to].zone)[3]*60+localParts(arrive,byId[edge.to].zone)[4]>q.arriveBefore) continue;
        results.push({id:next.map(e=>e.from+"-"+e.to+"-"+e.mode+"-"+e.depart).join("_"),segments:next,cost,duration,wait:duration-next.reduce((s,e)=>s+e.minutes,0),km:next.reduce((s,e)=>s+e.km,0),transfers:next.length-1,co2:next.reduce((s,e)=>s+e.co2,0)*(q.passengers??1),depart:next[0].depart,arrive,dataType:"demo"});
      } else if(next.length<maxLegs) visit(edge.to,arrive,next,new Set([...seen,edge.to]));
    }
  };
  visit(q.origin,start,[],new Set([q.origin]));
  const unique=[...new Map(results.map(r=>[r.id,r])).values()];
  return unique.sort((a,b)=>q.sort==="cheapest"?a.cost-b.cost:q.sort==="fastest"?a.duration-b.duration:q.sort==="direct"?a.transfers-b.transfers:(a.cost/100+a.duration/15+a.transfers*25)-(b.cost/100+b.duration/15+b.transfers*25)).slice(0,50);
}

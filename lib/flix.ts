import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {byId,distance,localDay,localParts,type Journey,type Place,type Search} from "./travel";

export type Feed={
  timezone:string;stops:Record<string,Place>;
  services:Record<string,{start:string;end:string;days:boolean[];exceptions:Record<string,boolean>}>;
  trips:{service:string;stops:{id:string;city:string;arrival:number;departure:number;sequence:number;pickup:boolean;dropoff:boolean}[]}[];
};
let feedPromise:Promise<Feed|null>|undefined;
function getFeed() {
  return feedPromise??=readFile(join(process.cwd(),"data","flix.generated.json"),"utf8")
    .then(s=>JSON.parse(s) as Feed).catch(()=>null);
}
function serviceActive(s:Feed["services"][string]|undefined,day:string) {
  if(!s)return false;
  if(Object.hasOwn(s.exceptions,day))return s.exceptions[day];
  const weekday=new Date(day.slice(0,4)+"-"+day.slice(4,6)+"-"+day.slice(6,8)+"T00:00:00Z").getUTCDay();
  return !!s.start&&day>=s.start&&day<=s.end&&!!s.days[weekday];
}
export function flixJourneysFromFeed(feed:Feed,q:Search):Journey[] {
  const a=byId[q.origin],b=byId[q.destination];
  if(!a||!b||a.id===b.id||a.country!=="India"||b.country!=="India"||q.budget||
    q.modes?.length&&!q.modes.includes("Bus")||!["UTC","Etc/UTC"].includes(feed.timezone))return [];
  const [y,m,d]=q.date.split("-").map(Number),midnight=Date.UTC(y,m-1,d);
  if(!Number.isFinite(midnight))return [];
  const results:Journey[]=[];
  // GTFS times are measured in the agency timezone and can exceed 24:00.
  for(let offset=-2;offset<=0;offset++) {
    const base=midnight+offset*86400000,day=new Date(base).toISOString().slice(0,10).replaceAll("-","");
    const active=new Set(Object.entries(feed.services).filter(([,s])=>serviceActive(s,day)).map(([id])=>id));
    for(const trip of feed.trips) {
      if(!active.has(trip.service))continue;
      for(let i=0;i<trip.stops.length;i++) {
        const start=trip.stops[i];
        if(start.city!==a.id||!start.pickup)continue;
        const depart=base+start.departure*1000;
        if(localDay(depart,"Asia/Kolkata")!==q.date)continue;
        const [,,,h,min]=localParts(depart,"Asia/Kolkata");
        if(h*60+min<(q.departAfter??0))continue;
        for(const end of trip.stops.slice(i+1)) {
          if(end.city!==b.id||!end.dropoff)continue;
          const arrive=base+end.arrival*1000,duration=Math.round((arrive-depart)/60000);
          const from=feed.stops[start.id],to=feed.stops[end.id];
          if(!from||!to||duration<=0||q.maxDuration&&duration>q.maxDuration)continue;
          const [,,,ah,am]=localParts(arrive,"Asia/Kolkata");
          if(q.arriveBefore!==undefined&&ah*60+am>q.arriveBefore)continue;
          const km=Math.round(distance(from,to));
          results.push({id:["flix",start.id,end.id,depart].join(":"),segments:[{
            from:from.id,to:to.id,fromPlace:from,toPlace:to,mode:"Bus",minutes:duration,
            departure:h*60+min,fare:0,co2:0,depart,arrive,km,provider:"FlixBus India"
          }],cost:0,priceKnown:false,duration,wait:0,km,transfers:0,co2:0,depart,arrive,
            dataType:"operator",source:"flix"});
          break;
        }
      }
    }
  }
  return results.sort((a,b)=>a.depart-b.depart).slice(0,30);
}
export async function flixJourneys(q:Search) {
  if(byId[q.origin]?.country!=="India"||byId[q.destination]?.country!=="India")return [];
  const feed=await getFeed();
  return feed?flixJourneysFromFeed(feed,q):[];
}

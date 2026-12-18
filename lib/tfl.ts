import {byId,distance,localToUtc,localParts,type Journey,type Mode,type Place,type Search,type Segment} from "./travel";
// TfL is a regional journey-planning source, not a ticketing or fare guarantee.
const london=new Set(["london","london-kings-cross","london-victoria","london-waterloo","london-paddington","london-bridge","heathrow"]);
const modeMap:Record<string,Mode>={walking:"Walk",tube:"Metro",dlr:"Metro",tram:"Metro",bus:"Bus",
  overground:"Train","elizabeth-line":"Train","national-rail":"Train",cycling:"Cycle"};
type TflPoint={commonName?:string;lat?:number;lon?:number};
type TflLeg={departureTime:string;arrivalTime:string;duration:number;distance?:number;
  mode:{id?:string;name?:string};departurePoint:TflPoint;arrivalPoint:TflPoint};
type TflJourney={startDateTime:string;arrivalDateTime:string;duration:number;legs:TflLeg[];fare?:{totalCost?:number}};
export function supportsTfl(q:Search){return london.has(q.origin)&&london.has(q.destination)&&q.origin!==q.destination;}
function londonTime(value:string) {
  if(/[zZ]|[+-]\d\d:\d\d$/.test(value))return Date.parse(value);
  const match=value.match(/^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)(?::(\d\d))?/);
  if(!match)return NaN;
  return localToUtc(match[1],Number(match[2])*60+Number(match[3]),"Europe/London")+Number(match[4]??0)*1000;
}
function point(p:TflPoint):Place|null {
  if(!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||!p.commonName)return null;
  const id="tfl:"+p.lat+","+p.lon;
  return {id,name:p.commonName.slice(0,200),country:"UK",kind:"Station",lat:p.lat!,lng:p.lon!,zone:"Europe/London"};
}
export function mapTflJourney(j:TflJourney,q:Search,index:number):Journey|null {
  if(!Array.isArray(j.legs)||!j.legs.length||j.legs.length>12)return null;
  const segments:Segment[]=[];
  for(const l of j.legs) {
    const mode=modeMap[l.mode?.id??l.mode?.name??""],from=point(l.departurePoint),to=point(l.arrivalPoint);
    const depart=londonTime(l.departureTime),arrive=londonTime(l.arrivalTime);
    if(!mode||!from||!to||!Number.isFinite(depart)||!Number.isFinite(arrive)||arrive<depart)return null;
    const [,, ,h,m]=localParts(depart,"Europe/London");
    segments.push({from:from.id,to:to.id,fromPlace:from,toPlace:to,mode,depart,arrive,
      minutes:Math.round((arrive-depart)/60000),departure:h*60+m,fare:0,co2:0,
      km:Math.round(distance(from,to)*10)/10,provider:"Transport for London"});
  }
  const depart=segments[0].depart,arrive=segments.at(-1)!.arrive,duration=Math.round((arrive-depart)/60000);
  const rides=segments.filter(s=>s.mode!=="Walk").length,transfers=Math.max(0,rides-1);
  if(transfers>(q.maxTransfers??2)||q.maxDuration&&duration>q.maxDuration)return null;
  if(q.modes?.length&&(!segments.some(s=>q.modes!.includes(s.mode))||
    segments.some(s=>s.mode!=="Walk"&&!q.modes!.includes(s.mode))))return null;
  if(q.arriveBefore!==undefined){const [,,,h,m]=localParts(arrive,"Europe/London");if(h*60+m>q.arriveBefore)return null;}
  const pence=j.fare?.totalCost,known=typeof pence==="number"&&pence>0;
  const amount=known?pence/100*(q.passengers??1):0;
  // Display the original GBP fare. INR equivalent is an indicative sorting value.
  const cost=known?Math.round(amount/0.0095):0;
  if(q.budget&&(!known||cost>q.budget))return null;
  return {id:["tfl",q.origin,q.destination,q.date,depart,index].join(":"),segments,cost,
    duration,wait:Math.max(0,duration-segments.reduce((n,s)=>n+s.minutes,0)),
    km:Math.round(segments.reduce((n,s)=>n+s.km,0)*10)/10,transfers,co2:0,depart,arrive,
    dataType:"operator",source:"tfl",priceKnown:known,...(known?{nativeFare:{amount,currency:"GBP" as const}}:{})};
}
export async function tflJourneys(q:Search):Promise<Journey[]> {
  if(!supportsTfl(q))return [];
  const a=byId[q.origin],b=byId[q.destination];
  const url=new URL("https://api.tfl.gov.uk/Journey/JourneyResults/"+a.lat+","+a.lng+"/to/"+b.lat+","+b.lng);
  const mins=q.departAfter??0;
  url.search=new URLSearchParams({mode:"tube,overground,elizabeth-line,dlr,tram,bus,national-rail",
    date:q.date.replaceAll("-",""),time:String(Math.floor(mins/60)).padStart(2,"0")+String(mins%60).padStart(2,"0"),timeIs:"Departing"}).toString();
  if(process.env.TFL_APP_KEY)url.searchParams.set("app_key",process.env.TFL_APP_KEY);
  const r=await fetch(url,{headers:{Accept:"application/json"},next:{revalidate:60},signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error("TfL journey service unavailable");
  const data=await r.json();
  return (Array.isArray(data.journeys)?data.journeys:[]).slice(0,20)
    .map((j:TflJourney,i:number)=>mapTflJourney(j,q,i)).filter((j:Journey|null):j is Journey=>!!j);
}
export async function tflStatus() {
  const url=new URL("https://api.tfl.gov.uk/Line/Mode/tube,dlr,overground,elizabeth-line,tram/Status");
  if(process.env.TFL_APP_KEY)url.searchParams.set("app_key",process.env.TFL_APP_KEY);
  const r=await fetch(url,{headers:{Accept:"application/json"},next:{revalidate:120},signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error("TfL status unavailable");
  const lines=await r.json();
  return (Array.isArray(lines)?lines:[]).map((l:{id:string;name:string;lineStatuses?:{statusSeverityDescription?:string}[]})=>({id:String(l.id),name:String(l.name),
    status:(Array.isArray(l.lineStatuses)?l.lineStatuses:[]).map((s:{statusSeverityDescription?:string})=>s.statusSeverityDescription??"Unknown").join(", ")}));
}

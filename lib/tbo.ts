import {isIP} from "node:net";
import {byId,distance,localParts,localToUtc,type Journey,type Search,type Segment} from "./travel";
import {airportByCode,supplierBusId} from "./catalog";

// Server-only. Credentials and supplier transaction identifiers never reach the browser.
const shared="https://sharedapi.tektravels.com";
const bus="https://BusBE.tektravels.com/Busservice.svc/rest";
const air="https://api.tektravels.com/BookingEngineService_Air/AirService.svc/rest";
export function tboReady() {
  return process.env.TBO_ENABLED==="true"&&!!process.env.TBO_USERNAME&&!!process.env.TBO_PASSWORD&&
    isIP(process.env.TBO_SERVER_IP??"")!==0;
}
export class SupplierLocationError extends Error {}
export function tboSupports(q:Search) {
  const a=byId[q.origin],b=byId[q.destination];
  if(!a||!b||a.id===b.id)return false;
  if(a.id.startsWith("airport:")&&b.id.startsWith("airport:"))
    return (q.passengers??1)<=9&&(!q.modes?.length||q.modes.includes("Flight"));
  if(/^(bus|geo):/.test(a.id)&&/^(bus|geo):/.test(b.id))
    return !q.modes?.length||q.modes.includes("Bus");
  return false;
}
async function post(url:string,body:unknown):Promise<Record<string,unknown>> {
  const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},
    body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw Error("TBO request failed");
  return await r.json() as Record<string,unknown>;
}
let session:Promise<{token:string;expires:number}>|undefined;
async function token() {
  if(!session)session=(async()=>{
    const r=await post(shared+"/SharedData.svc/rest/Authenticate",{
      ClientId:"ApiIntegrationNew",UserName:process.env.TBO_USERNAME,Password:process.env.TBO_PASSWORD,
      EndUserIp:process.env.TBO_SERVER_IP
    });
    if(r.Status!==1||typeof r.TokenId!=="string"||!r.TokenId)throw Error("TBO authentication failed");
    return {token:r.TokenId,expires:Date.now()+10*60000};
  })().catch(e=>{session=undefined;throw e;});
  const s=await session;
  if(s.expires<Date.now()){session=undefined;return token();}
  return s.token;
}
export type City={CityId:number;CityName:string};
let cityCache:{until:number;cities:City[]}|undefined;
async function busCities(t:string,ip:string) {
  if(cityCache&&cityCache.until>Date.now())return cityCache.cities;
  const r=await post(shared+"/StaticData.svc/rest/GetBusCityList",{TokenId:t,IpAddress:ip,ClientId:"ApiIntegrationNew"});
  if(r.Status!==1||!Array.isArray(r.BusCities))throw Error("TBO city list unavailable");
  const cities=r.BusCities as City[];
  cityCache={until:Date.now()+6*3600000,cities};
  return cities;
}
export async function tboBusCities(ip:string) {
  if(!tboReady()||!isIP(ip))return [];
  return busCities(await token(),ip);
}
function indiaTime(s:unknown) {
  if(typeof s!=="string")return NaN;
  const m=s.match(/^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)(?::(\d\d))?$/);
  return m?localToUtc(m[1],+m[2]*60 + +m[3],"Asia/Kolkata")+(+(m[4]??0))*1000:NaN;
}
function eligible(q:Search,mode:"Bus"|"Flight",depart:number,arrive:number,cost:number,transfers:number) {
  if(!Number.isFinite(depart)||!Number.isFinite(arrive)||arrive<=depart||!Number.isFinite(cost)||cost<=0)return false;
  const [,,,h,m]=localParts(depart,"Asia/Kolkata");
  const [y,mo,d]=localParts(depart,"Asia/Kolkata");
  const day=[y,String(mo).padStart(2,"0"),String(d).padStart(2,"0")].join("-");
  const [,,,ah,am]=localParts(arrive,"Asia/Kolkata");
  return day===q.date&&h*60+m>=(q.departAfter??0)&&
    (q.arriveBefore===undefined||ah*60+am<=q.arriveBefore)&&
    (!q.budget||cost<=q.budget)&&(!q.maxDuration||(arrive-depart)/60000<=q.maxDuration)&&
    transfers<=(q.maxTransfers??2)&&(!q.modes?.length||q.modes.includes(mode));
}
type BusResult={ResultIndex:number;TravelName:string;DepartureTime:string;ArrivalTime:string;AvailableSeats:number;
  BusType?:string;BusPrice?:{CurrencyCode:string;PublishedPrice:number};BoardingPointsDetails?:{CityPointName:string}[];
  DroppingPointsDetails?:{CityPointName:string}[]};
export function mapTboBus(r:BusResult,q:Search):Journey|null {
  const a=byId[q.origin],b=byId[q.destination];
  if(!a||!b||r.BusPrice?.CurrencyCode!=="INR"||r.AvailableSeats<(q.passengers??1))return null;
  const depart=indiaTime(r.DepartureTime),arrive=indiaTime(r.ArrivalTime),cost=Number(r.BusPrice.PublishedPrice)*(q.passengers??1);
  if(!eligible(q,"Bus",depart,arrive,cost,0))return null;
  const duration=Math.round((arrive-depart)/60000),km=Math.round(distance(a,b));
  const [,,,h,m]=localParts(depart,"Asia/Kolkata");
  const segment:Segment={from:a.id,to:b.id,mode:"Bus",depart,arrive,minutes:duration,departure:h*60+m,
    fare:cost,co2:0,km,provider:String(r.TravelName??"Bus operator").slice(0,120),
    ...(/^(bus|geo):/.test(a.id)?{fromPlace:a,toPlace:b}:{})};
  return {id:["tbo-bus",a.id,b.id,depart,r.ResultIndex].join(":"),segments:[segment],cost,duration,wait:0,km,
    transfers:0,co2:0,depart,arrive,dataType:"operator",source:"tbo",
    liveDetails:{seats:r.AvailableSeats,description:String(r.BusType??"").slice(0,200),
      boarding:(r.BoardingPointsDetails??[]).map(x=>x.CityPointName).filter(x=>typeof x==="string").slice(0,20).map(x=>x.slice(0,200)),
      dropping:(r.DroppingPointsDetails??[]).map(x=>x.CityPointName).filter(x=>typeof x==="string").slice(0,20).map(x=>x.slice(0,200))}};
}
type AirSegment={Airline?:{AirlineName?:string;FlightNumber?:string};NoOfSeatAvailable?:number;
  Origin:{Airport:{AirportCode:string};DepTime:string};Destination:{Airport:{AirportCode:string};ArrTime:string}};
type AirResult={Fare?:{Currency:string;PublishedFare:number};Segments?:AirSegment[][]};
function zonedTime(s:string,zone:string) {
  const m=s?.match(/^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)(?::(\d\d))?$/);
  return m?localToUtc(m[1],+m[2]*60 + +m[3],zone)+(+(m[4]??0))*1000:NaN;
}
export async function mapInternationalAir(r:AirResult,q:Search,index:number):Promise<Journey|null> {
  const list=r.Segments?.[0],cost=Number(r.Fare?.PublishedFare);
  if(!Array.isArray(list)||!list.length||list.length>5||r.Fare?.Currency!=="INR"||
    !Number.isFinite(cost)||cost<=0||list.length-1>(q.maxTransfers??2))return null;
  const segments:Segment[]=[];
  for(const leg of list) {
    const a=await airportByCode(leg.Origin?.Airport?.AirportCode),b=await airportByCode(leg.Destination?.Airport?.AirportCode);
    if(!a||!b)return null;
    const depart=zonedTime(leg.Origin.DepTime,a.zone),arrive=zonedTime(leg.Destination.ArrTime,b.zone);
    if(!Number.isFinite(depart)||!Number.isFinite(arrive)||arrive<=depart||
      segments.length&&depart<segments.at(-1)!.arrive)return null;
    if(typeof leg.NoOfSeatAvailable==="number"&&leg.NoOfSeatAvailable<(q.passengers??1))return null;
    const [,,,h,m]=localParts(depart,a.zone);
    segments.push({from:a.id,to:b.id,fromPlace:a,toPlace:b,mode:"Flight",depart,arrive,
      minutes:Math.round((arrive-depart)/60000),departure:h*60+m,fare:segments.length?0:cost,
      co2:0,km:Math.round(distance(a,b)),provider:[leg.Airline?.AirlineName,leg.Airline?.FlightNumber].filter(Boolean).join(" ").slice(0,120)||"Airline"});
  }
  const first=segments[0],last=segments.at(-1)!;
  if(first.from!==q.origin||last.to!==q.destination)return null;
  const origin=first.fromPlace!,[y,mo,d,h,m]=localParts(first.depart,origin.zone);
  const day=[y,String(mo).padStart(2,"0"),String(d).padStart(2,"0")].join("-");
  const duration=Math.round((last.arrive-first.depart)/60000);
  const [,,,ah,am]=localParts(last.arrive,last.toPlace!.zone);
  if(day!==q.date||h*60+m<(q.departAfter??0)||q.budget&&cost>q.budget||
    q.maxDuration&&duration>q.maxDuration||q.arriveBefore!==undefined&&ah*60+am>q.arriveBefore)return null;
  return {id:["tbo-air",q.origin,q.destination,first.depart,index].join(":"),segments,cost,duration,
    wait:Math.max(0,duration-segments.reduce((n,s)=>n+s.minutes,0)),km:segments.reduce((n,s)=>n+s.km,0),
    transfers:segments.length-1,co2:0,depart:first.depart,arrive:last.arrive,dataType:"operator",source:"tbo",
    liveDetails:{description:"Flight itinerary",seats:list[0].NoOfSeatAvailable}};
}
export async function tboJourneys(q:Search,clientIp?:string):Promise<Journey[]> {
  if(!tboReady()||!clientIp||!isIP(clientIp))return [];
  const a=byId[q.origin],b=byId[q.destination];
  if(a&&b&&q.origin.startsWith("airport:")&&q.destination.startsWith("airport:")) {
    if((q.passengers??1)>9||q.modes?.length&&!q.modes.includes("Flight"))return [];
    const t=await token(),time=q.date+"T00:00:00";
    const r=await post(air+"/Search",{TokenId:t,EndUserIp:clientIp,AdultCount:q.passengers??1,ChildCount:0,
      InfantCount:0,DirectFlight:false,OneStopFlight:false,JourneyType:1,PreferredAirlines:null,
      Segments:[{Origin:a.id.slice(8),Destination:b.id.slice(8),FlightCabinClass:2,
        PreferredDepartureTime:time,PreferredArrivalTime:time}],Sources:null});
    const result=r.Response as {ResponseStatus:number;Results?:AirResult[][]}|undefined;
    if(result?.ResponseStatus!==1)throw Error("TBO flight search unavailable");
    return (await Promise.all((result.Results??[]).flat().slice(0,100).map((x,i)=>mapInternationalAir(x,q,i))))
      .filter((x):x is Journey=>!!x);
  }
  if(a&&b&&/^(bus|geo):/.test(q.origin)&&/^(bus|geo):/.test(q.destination)) {
    if(q.modes?.length&&!q.modes.includes("Bus"))return [];
    const t=await token();
    const [origin,destination]=await Promise.all([supplierBusId(q.origin,clientIp),supplierBusId(q.destination,clientIp)]);
    if(origin===undefined||destination===undefined||origin===destination)throw new SupplierLocationError("Locations do not match supplier cities.");
    const r=await post(bus+"/Search",{TokenId:t,EndUserIp:clientIp,OriginId:origin,
      DestinationId:destination,DateOfJourney:q.date.replaceAll("-","/"),PreferredCurrency:"INR"});
    const result=r.BusSearchResult as {ResponseStatus:number;BusResults?:BusResult[]}|undefined;
    if(result?.ResponseStatus!==1)throw Error("TBO bus search unavailable");
    return (result.BusResults??[]).map(x=>mapTboBus(x,q)).filter((x):x is Journey=>!!x);
  }
  return [];
}

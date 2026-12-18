import {isIP} from "node:net";
import {byId,distance,localParts,localToUtc,type Journey,type Search,type Segment} from "./travel";

// Server-only. Credentials and supplier transaction identifiers never reach the browser.
const shared="https://sharedapi.tektravels.com";
const bus="https://BusBE.tektravels.com/Busservice.svc/rest";
const air="https://api.tektravels.com/BookingEngineService_Air/AirService.svc/rest";
const indiaAirports:Record<string,string>={
  vijayawada:"VGA",vga:"VGA","new-delhi":"DEL",del:"DEL",hyderabad:"HYD",hyd:"HYD",
  bengaluru:"BLR",mumbai:"BOM",bom:"BOM",goa:"GOI",chennai:"MAA",kochi:"COK",
  jaipur:"JAI",kolkata:"CCU",agra:"AGR"
};
const cityNames:Record<string,string[]>={
  vijayawada:["vijayawada","bezwada"],"new-delhi":["new delhi","delhi"],
  bengaluru:["bengaluru","bangalore"],hyderabad:["hyderabad"],mumbai:["mumbai","bombay"],
  goa:["goa","panaji"],chennai:["chennai","madras"],kochi:["kochi","cochin"],
  jaipur:["jaipur"],kolkata:["kolkata","calcutta"],agra:["agra"]
};
const norm=(s:string)=>s.toLowerCase().trim().replace(/\s+/g," ");
export function tboReady() {
  return process.env.TBO_ENABLED==="true"&&!!process.env.TBO_USERNAME&&!!process.env.TBO_PASSWORD&&
    isIP(process.env.TBO_SERVER_IP??"")!==0;
}
export function tboSupports(q:Search) {
  const a=byId[q.origin],b=byId[q.destination];
  if(!a||!b||a.id===b.id||a.country!=="India"||b.country!=="India")return false;
  return (!!cityNames[a.id]&&!!cityNames[b.id]&&(!q.modes?.length||q.modes.includes("Bus")))||
    (!!indiaAirports[a.id]&&!!indiaAirports[b.id]&&indiaAirports[a.id]!==indiaAirports[b.id]&&
      (q.passengers??1)<=9&&(!q.modes?.length||q.modes.includes("Flight")));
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
type City={CityId:number;CityName:string};
let cityCache:{until:number;cities:City[]}|undefined;
async function busCities(t:string,ip:string) {
  if(cityCache&&cityCache.until>Date.now())return cityCache.cities;
  const r=await post(shared+"/StaticData.svc/rest/GetBusCityList",{TokenId:t,IpAddress:ip,ClientId:"ApiIntegrationNew"});
  if(r.Status!==1||!Array.isArray(r.BusCities))throw Error("TBO city list unavailable");
  const cities=r.BusCities as City[];
  cityCache={until:Date.now()+6*3600000,cities};
  return cities;
}
export function findBusCity(cities:City[],id:string) {
  const aliases=cityNames[id]??[];
  for(const name of aliases) {
    const matches=cities.filter(c=>typeof c.CityName==="string"&&norm(c.CityName)===name);
    if(matches.length===1)return matches[0].CityId;
  }
  return undefined;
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
    fare:cost,co2:0,km,provider:String(r.TravelName??"Bus operator").slice(0,120)};
  return {id:["tbo-bus",a.id,b.id,depart,r.ResultIndex].join(":"),segments:[segment],cost,duration,wait:0,km,
    transfers:0,co2:0,depart,arrive,dataType:"operator",source:"tbo",
    liveDetails:{seats:r.AvailableSeats,description:String(r.BusType??"").slice(0,200),
      boarding:(r.BoardingPointsDetails??[]).map(x=>x.CityPointName).filter(x=>typeof x==="string").slice(0,20).map(x=>x.slice(0,200)),
      dropping:(r.DroppingPointsDetails??[]).map(x=>x.CityPointName).filter(x=>typeof x==="string").slice(0,20).map(x=>x.slice(0,200))}};
}
type AirSegment={Airline?:{AirlineName?:string;FlightNumber?:string};NoOfSeatAvailable?:number;
  Origin:{Airport:{AirportCode:string};DepTime:string};Destination:{Airport:{AirportCode:string};ArrTime:string}};
type AirResult={Fare?:{Currency:string;PublishedFare:number};Segments?:AirSegment[][]};
export function mapTboAir(r:AirResult,q:Search,index:number):Journey|null {
  const a=byId[q.origin],b=byId[q.destination],list=r.Segments?.[0];
  if(!a||!b||!Array.isArray(list)||!list.length||list.length>4||r.Fare?.Currency!=="INR")return null;
  const cost=Number(r.Fare.PublishedFare);
  const depart=indiaTime(list[0]?.Origin?.DepTime),arrive=indiaTime(list.at(-1)?.Destination?.ArrTime);
  if(!eligible(q,"Flight",depart,arrive,cost,list.length-1))return null;
  // Restrict to direct domestic flights until airport-specific time zones and locations are available.
  if(list.length!==1||list[0].Origin?.Airport?.AirportCode!==indiaAirports[a.id]||
    list[0].Destination?.Airport?.AirportCode!==indiaAirports[b.id])return null;
  if(typeof list[0].NoOfSeatAvailable==="number"&&list[0].NoOfSeatAvailable<(q.passengers??1))return null;
  const duration=Math.round((arrive-depart)/60000),km=Math.round(distance(a,b));
  const [,,,h,m]=localParts(depart,"Asia/Kolkata");
  const airline=[list[0].Airline?.AirlineName,list[0].Airline?.FlightNumber].filter(Boolean).join(" ");
  return {id:["tbo-air",a.id,b.id,depart,index].join(":"),segments:[{from:a.id,to:b.id,mode:"Flight",
    depart,arrive,minutes:duration,departure:h*60+m,fare:cost,co2:0,km,provider:airline||"Airline"}],
    cost,duration,wait:0,km,transfers:0,co2:0,depart,arrive,dataType:"operator",source:"tbo",
    liveDetails:{seats:list[0].NoOfSeatAvailable,description:indiaAirports[a.id]+" → "+indiaAirports[b.id]+" · Direct flight"}};
}
export async function tboJourneys(q:Search,clientIp?:string):Promise<Journey[]> {
  if(!tboReady()||!clientIp||!isIP(clientIp))return [];
  const a=byId[q.origin],b=byId[q.destination];
  if(!a||!b||a.country!=="India"||b.country!=="India")return [];
  const busOk=!!cityNames[a.id]&&!!cityNames[b.id]&&(!q.modes?.length||q.modes.includes("Bus"));
  const airOk=!!indiaAirports[a.id]&&!!indiaAirports[b.id]&&indiaAirports[a.id]!==indiaAirports[b.id]&&
    (q.passengers??1)<=9&&(!q.modes?.length||q.modes.includes("Flight"));
  if(!busOk&&!airOk)return [];
  const t=await token();
  const tasks:Promise<Journey[]>[]=[];
  if(busOk)tasks.push((async()=>{
    const cities=await busCities(t,clientIp),origin=findBusCity(cities,a.id),destination=findBusCity(cities,b.id);
    if(origin===undefined||destination===undefined||origin===destination)return [];
    const r=await post(bus+"/Search",{TokenId:t,EndUserIp:clientIp,OriginId:origin,DestinationId:destination,
      DateOfJourney:q.date.replaceAll("-","/"),PreferredCurrency:"INR"});
    const result=r.BusSearchResult as {ResponseStatus:number;BusResults?:BusResult[]}|undefined;
    if(result?.ResponseStatus!==1)throw Error("TBO bus search unavailable");
    return (result.BusResults??[]).map(x=>mapTboBus(x,q)).filter((x):x is Journey=>!!x);
  })());
  if(airOk)tasks.push((async()=>{
    const time=q.date+"T00:00:00";
    const r=await post(air+"/Search",{TokenId:t,EndUserIp:clientIp,AdultCount:q.passengers??1,ChildCount:0,
      InfantCount:0,DirectFlight:true,OneStopFlight:false,JourneyType:1,PreferredAirlines:null,
      Segments:[{Origin:indiaAirports[a.id],Destination:indiaAirports[b.id],FlightCabinClass:2,
        PreferredDepartureTime:time,PreferredArrivalTime:time}],Sources:null});
    const result=r.Response as {ResponseStatus:number;Results?:AirResult[][]}|undefined;
    if(result?.ResponseStatus!==1)throw Error("TBO flight search unavailable");
    return (result.Results??[]).flat().slice(0,100).map((x,i)=>mapTboAir(x,q,i)).filter((x):x is Journey=>!!x);
  })());
  const results=await Promise.allSettled(tasks);
  if(results.every(r=>r.status==="rejected")) {session=undefined;throw Error("TBO search unavailable");}
  return results.flatMap(r=>r.status==="fulfilled"?r.value:[]);
}

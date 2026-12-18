import {edges, type Edge, type Mode, type Search, type Journey, searchJourneys} from "./travel";
import {tflJourneys} from "./tfl";
import {flixJourneys} from "./flix";
import {tboJourneys} from "./tbo";
// Operator adapters provide estimates or timetables, never confirmed quotes.
export interface TransportProvider {
  id:string; dataType:"demo"|"live"; modes:Mode[];
  search(query:Search):Promise<Edge[]>;
  journeys?(query:Search):Promise<Journey[]>;
  availability(serviceId:string):Promise<"unknown"|"available"|"unavailable">;
  bookingLink(from:string,to:string):string|null;
  book?(serviceId:string,passengers:unknown):Promise<{reference:string;status:"confirmed"|"pending"}>;
  cancel?(reference:string):Promise<{status:string}>;
  status?(reference:string):Promise<{status:string}>;
}
export const demoProvider:TransportProvider={
  id:"demo",dataType:"demo",modes:["Flight","Train","Bus","Metro","Ferry","Taxi","Car","Walk","Cycle"],
  async search(){return edges;}, async availability(){return "unknown";}, bookingLink(){return null;}
};
export const tflProvider:TransportProvider={
  id:"tfl",dataType:"live",modes:["Train","Metro","Bus","Walk"],
  async search(){return [];},journeys:tflJourneys,async availability(){return "unknown";},bookingLink(){return "https://tfl.gov.uk/";}
};
export const flixProvider:TransportProvider={
  id:"flix",dataType:"live",modes:["Bus"],
  async search(){return [];},journeys:flixJourneys,async availability(){return "unknown";},bookingLink(){return "https://www.flixbus.in/";}
};
export const tboProvider:TransportProvider={
  id:"tbo",dataType:"live",modes:["Bus","Flight"],
  async search(){return [];},journeys:tboJourneys,async availability(){return "unknown";},bookingLink(){return null;}
};
export const providers:TransportProvider[]=[demoProvider,tflProvider,flixProvider,tboProvider];
export async function searchProviders(query:Search,disabled:string[]=[],clientIp?:string) {
  const results=await Promise.allSettled(providers.filter(p=>!disabled.includes(p.id)&&
    (p.id!=="demo"||process.env.ENABLE_DEMO_NETWORK==="true")).map(async p=>({
    edges:await p.search(query),journeys:p.id==="tbo"?await tboJourneys(query,clientIp):await p.journeys?.(query)??[]
  })));
  const available=results.flatMap(r=>r.status==="fulfilled"?r.value.edges:[]);
  const operator=results.flatMap(r=>r.status==="fulfilled"?r.value.journeys:[]);
  const journeys=[...searchJourneys(query,available),...operator];
  const price=(j:Journey)=>j.priceKnown===false?Infinity:j.cost;
  journeys.sort((a,b)=>query.sort==="cheapest"?price(a)-price(b):query.sort==="fastest"?a.duration-b.duration:
    query.sort==="direct"?a.transfers-b.transfers:
    (price(a)/100+a.duration/15+a.transfers*25)-(price(b)/100+b.duration/15+b.transfers*25));
  return {journeys:journeys.slice(0,50),partial:results.some(r=>r.status==="rejected")};
}

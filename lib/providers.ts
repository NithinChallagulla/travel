import {edges, type Edge, type Mode, type Search, searchJourneys} from "./travel";
// Replace this adapter with contracted provider APIs. Never treat demo fares as quotes.
export interface TransportProvider {
  id:string; dataType:"demo"|"live"; modes:Mode[];
  search(query:Search):Promise<Edge[]>;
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
export const providers:TransportProvider[]=[demoProvider];
export const operatorLinks:Partial<Record<Mode,string>>={
  Flight:"https://www.airindia.com/",Train:"https://www.irctc.co.in/",Bus:"https://www.redbus.in/",
  Metro:"https://www.delhimetrorail.com/",Ferry:"https://www.keralatourism.org/",
  Taxi:"https://www.uber.com/",Car:"https://www.avis.com/"
};
export async function searchProviders(query:Search,disabled:string[]=[]) {
  const results=await Promise.allSettled(providers.filter(p=>!disabled.includes(p.id)).map(p=>p.search(query)));
  const available=results.flatMap(r=>r.status==="fulfilled"?r.value:[]);
  return {journeys:searchJourneys(query,available),partial:results.some(r=>r.status==="rejected")};
}

import type {Mode,Search,Journey} from "./travel";
import {tboJourneys,SupplierLocationError} from "./tbo";

export interface TransportProvider {
  id:string; modes:Mode[];
  journeys(query:Search,clientIp?:string):Promise<Journey[]>;
}
export const providers:TransportProvider[]=[
  {id:"tbo",modes:["Bus","Flight"],journeys:tboJourneys}
];
// Search results come exclusively from configured live suppliers.
export async function searchProviders(query:Search,disabled:string[]=[],clientIp?:string) {
  const results=await Promise.allSettled(providers.filter(p=>!disabled.includes(p.id))
    .map(p=>p.journeys(query,clientIp)));
  const journeys=results.flatMap(r=>r.status==="fulfilled"?r.value:[]);
  journeys.sort((a,b)=>query.sort==="cheapest"?a.cost-b.cost:query.sort==="fastest"?a.duration-b.duration:
    query.sort==="direct"?a.transfers-b.transfers:
    (a.cost/100+a.duration/15+a.transfers*25)-(b.cost/100+b.duration/15+b.transfers*25));
  return {journeys:journeys.slice(0,50),partial:results.some(r=>r.status==="rejected"),
    locationUnavailable:results.some(r=>r.status==="rejected"&&r.reason instanceof SupplierLocationError)};
}

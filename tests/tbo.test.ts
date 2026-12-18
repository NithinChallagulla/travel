import test from "node:test";
import assert from "node:assert/strict";
import {findBusCity,mapTboBus,mapTboAir,tboJourneys,tboSupports} from "../lib/tbo";
import {journeySchema} from "../lib/state";

const q={origin:"hyderabad",destination:"vijayawada",date:"2027-01-10",passengers:2};
const bus={ResultIndex:1,TravelName:"Test operator",DepartureTime:"2027-01-10T08:00:00",
  ArrivalTime:"2027-01-10T13:00:00",AvailableSeats:8,BusType:"AC",
  BusPrice:{CurrencyCode:"INR",PublishedPrice:500},BoardingPointsDetails:[{CityPointName:"Bus station"}]};
test("TBO bus maps reported price and seats and respects filters",()=>{
  const j=mapTboBus(bus,q)!;
  assert.equal(j.cost,1000);
  assert.equal(j.liveDetails?.seats,8);
  assert.ok(journeySchema.safeParse(j).success);
  assert.equal(mapTboBus({...bus,AvailableSeats:1},q),null);
  assert.equal(mapTboBus(bus,{...q,budget:999}),null);
  assert.equal(findBusCity([{CityId:1,CityName:"Bangalore"}],"bengaluru"),1);
  assert.equal(findBusCity([{CityId:1,CityName:"Delhi"},{CityId:2,CityName:"Delhi"}],"new-delhi"),undefined);
});
test("TBO direct domestic flight maps supplier total",()=>{
  const air={Fare:{Currency:"INR",PublishedFare:8000},Segments:[[
    {Airline:{AirlineName:"Test airline",FlightNumber:"123"},NoOfSeatAvailable:5,
      Origin:{Airport:{AirportCode:"HYD"},DepTime:"2027-01-10T08:00:00"},
      Destination:{Airport:{AirportCode:"VGA"},ArrTime:"2027-01-10T09:00:00"}}
  ]]};
  const j=mapTboAir(air,q,0)!;
  assert.equal(j.cost,8000);
  assert.ok(journeySchema.safeParse(j).success);
  assert.ok(tboSupports(q));
  assert.equal(mapTboAir(air,{...q,departAfter:600},0),null);
});
test("TBO performs authenticated supplier searches when configured",async t=>{
  const old={...process.env};
  Object.assign(process.env,{TBO_ENABLED:"true",TBO_USERNAME:"test",TBO_PASSWORD:"test",TBO_SERVER_IP:"192.0.2.1"});
  t.after(()=>{for(const k of ["TBO_ENABLED","TBO_USERNAME","TBO_PASSWORD","TBO_SERVER_IP"]) {
    if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];
  }});
  const calls:string[]=[];
  t.mock.method(globalThis,"fetch",async (url:unknown,init?:RequestInit)=>{
    const path=String(url),body=JSON.parse(String(init?.body));calls.push(path);
    if(path.endsWith("/Authenticate"))return Response.json({Status:1,TokenId:"test-token"});
    assert.equal(body.TokenId,"test-token");
    if(path.endsWith("/GetBusCityList"))return Response.json({Status:1,BusCities:[
      {CityId:1,CityName:"Hyderabad"},{CityId:2,CityName:"Vijayawada"}]});
    if(path.includes("Busservice"))return Response.json({BusSearchResult:{ResponseStatus:1,BusResults:[bus]}});
    return Response.json({Response:{ResponseStatus:1,Results:[]}});
  });
  const journeys=await tboJourneys(q,"192.0.2.2");
  assert.equal(journeys.length,1);
  assert.ok(calls.some(x=>x.endsWith("/Search")&&x.includes("Busservice")));
  assert.ok(calls.some(x=>x.endsWith("/Search")&&x.includes("AirService")));
});

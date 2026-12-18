import test from "node:test";
import assert from "node:assert/strict";
import {mapTboBus,mapInternationalAir,tboJourneys,tboSupports} from "../lib/tbo";
import {resolvePlaces,searchPlaces} from "../lib/catalog";
import {journeySchema} from "../lib/state";

test("global airport catalog resolves international airports",async()=>{
  const places=await resolvePlaces(["airport:DEL","airport:LHR","airport:DXB"]);
  assert.equal(places.length,3);
  assert.equal(places[1].zone,"Europe/London");
  assert.ok((await searchPlaces("Heathrow","flight")).some(p=>p.id==="airport:LHR"));
});
test("Indian populated places resolve without inventing bus inventory",async()=>{
  const matches=await searchPlaces("Vijayawada","bus");
  assert.ok(matches.length);
  const places=await resolvePlaces([matches[0].id]);
  assert.equal(places[0].country,"India");
  assert.equal(places[0].id,matches[0].id);
  const regional=await searchPlaces("Rampur, Uttar Pradesh","bus");
  assert.ok(regional.some(p=>p.name.includes("Uttar Pradesh")));
});
test("international flight maps airport time zones and connection",async()=>{
  await resolvePlaces(["airport:DEL","airport:DXB","airport:LHR"]);
  const q={origin:"airport:DEL",destination:"airport:LHR",date:"2027-01-10",passengers:2};
  const leg=(a:string,dep:string,b:string,arr:string)=>({Airline:{AirlineName:"Test airline",FlightNumber:"123"},
    NoOfSeatAvailable:5,Origin:{Airport:{AirportCode:a},DepTime:dep},Destination:{Airport:{AirportCode:b},ArrTime:arr}});
  const r={Fare:{Currency:"INR",PublishedFare:40000},Segments:[[
    leg("DEL","2027-01-10T08:00:00","DXB","2027-01-10T10:30:00"),
    leg("DXB","2027-01-10T12:00:00","LHR","2027-01-10T15:30:00")
  ]]};
  const j=(await mapInternationalAir(r,q,0))!;
  assert.equal(j.transfers,1);
  assert.equal(j.cost,40000);
  assert.ok(journeySchema.safeParse(j).success);
  assert.ok(tboSupports(q));
  assert.equal(await mapInternationalAir(r,{...q,maxTransfers:0},0),null);
});
test("live bus search resolves supplier cities and authenticates",async t=>{
  const old={...process.env};
  Object.assign(process.env,{TBO_ENABLED:"true",TBO_USERNAME:"test",TBO_PASSWORD:"test",TBO_SERVER_IP:"192.0.2.1"});
  t.after(()=>{for(const k of ["TBO_ENABLED","TBO_USERNAME","TBO_PASSWORD","TBO_SERVER_IP"]) {
    if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];
  }});
  t.mock.method(globalThis,"fetch",async (url:unknown,init?:RequestInit)=>{
    const path=String(url),body=JSON.parse(String(init?.body));
    if(path.endsWith("/Authenticate"))return Response.json({Status:1,TokenId:"test-token"});
    assert.equal(body.TokenId,"test-token");
    if(path.endsWith("/GetBusCityList"))return Response.json({Status:1,BusCities:[
      {CityId:1,CityName:"Hyderabad"},{CityId:2,CityName:"Vijayawada"}]});
    if(path.includes("AirService")) {
      assert.equal(body.Segments[0].Origin,"DEL");assert.equal(body.Segments[0].Destination,"LHR");
      return Response.json({Response:{ResponseStatus:1,Results:[[{Fare:{Currency:"INR",PublishedFare:40000},
        Segments:[[{Airline:{AirlineName:"Test airline"},NoOfSeatAvailable:4,
          Origin:{Airport:{AirportCode:"DEL"},DepTime:"2027-01-10T08:00:00"},
          Destination:{Airport:{AirportCode:"LHR"},ArrTime:"2027-01-10T14:00:00"}}]]}]]}});
    }
    assert.equal(body.OriginId,1);assert.equal(body.DestinationId,2);
    return Response.json({BusSearchResult:{ResponseStatus:1,BusResults:[{ResultIndex:1,TravelName:"Test operator",
      DepartureTime:"2027-01-10T08:00:00",ArrivalTime:"2027-01-10T13:00:00",AvailableSeats:8,
      BusPrice:{CurrencyCode:"INR",PublishedPrice:500}}]}});
  });
  assert.equal((await searchPlaces("Hyderabad","bus","192.0.2.2"))[0].id,"bus:1");
  assert.equal((await resolvePlaces(["bus:1","bus:2"],"192.0.2.2")).length,2);
  const q={origin:"bus:1",destination:"bus:2",date:"2027-01-10",passengers:2};
  const j=(await tboJourneys(q,"192.0.2.2"))[0];
  assert.equal(j.cost,1000);assert.equal(j.liveDetails?.seats,8);
  assert.ok(journeySchema.safeParse(j).success);
  await resolvePlaces(["airport:DEL","airport:LHR"]);
  const flights=await tboJourneys({origin:"airport:DEL",destination:"airport:LHR",date:"2027-01-10"},"192.0.2.2");
  assert.equal(flights[0].cost,40000);
});

import test from "node:test";
import assert from "node:assert/strict";
import {mapTflJourney,supportsTfl} from "../lib/tfl";
import {flixJourneysFromFeed,type Feed} from "../lib/flix";
import {journeySchema} from "../lib/state";
import {byId} from "../lib/travel";

test("TfL maps local times, original fares and walking legs",()=>{
  const q={origin:"london-kings-cross",destination:"london-victoria",date:"2026-12-18",passengers:2};
  const a={commonName:"King's Cross",lat:51.53,lon:-0.12};
  const b={commonName:"Victoria",lat:51.49,lon:-0.14};
  const raw={startDateTime:"2026-12-18T10:00:00",arrivalDateTime:"2026-12-18T10:10:00",duration:10,
    fare:{totalCost:300},legs:[{departureTime:"2026-12-18T10:00:00",arrivalTime:"2026-12-18T10:10:00",
      duration:10,mode:{id:"tube"},departurePoint:a,arrivalPoint:b}]};
  assert.ok(supportsTfl(q));
  const j=mapTflJourney(raw,q,0)!;
  assert.equal(j.nativeFare?.amount,6);
  assert.equal(j.source,"tfl");
  assert.ok(journeySchema.safeParse(j).success);
  assert.equal(mapTflJourney(raw,{...q,budget:1},0),null);
});

test("Flix timetable honors service exceptions, local dates and unknown fares",()=>{
  const feed:Feed={timezone:"UTC",stops:{
    a:{...byId.hyderabad,id:"flix:a",kind:"Station"},
    b:{...byId.vijayawada,id:"flix:b",kind:"Station"}
  },services:{s:{start:"20261201",end:"20261231",days:Array(7).fill(true),exceptions:{"20261218":false}}},
    trips:[{service:"s",stops:[
      {id:"a",city:"hyderabad",arrival:3600,departure:3600,sequence:1,pickup:true,dropoff:true},
      {id:"b",city:"vijayawada",arrival:18000,departure:18000,sequence:2,pickup:true,dropoff:true}
    ]}]};
  const q={origin:"hyderabad",destination:"vijayawada",date:"2026-12-17"};
  const j=flixJourneysFromFeed(feed,q)[0];
  assert.ok(journeySchema.safeParse(j).success);
  assert.equal(j.priceKnown,false);
  assert.equal(flixJourneysFromFeed(feed,{...q,date:"2026-12-18"}).length,0);
  assert.equal(flixJourneysFromFeed(feed,{...q,budget:1000}).length,0);
});

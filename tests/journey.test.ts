import test from "node:test";
import assert from "node:assert/strict";
import {searchJourneys,localToUtc,localDay,byId} from "../lib/travel";
import {searchSchema,stateSchema} from "../lib/state";
import {searchProviders} from "../lib/providers";
const query={origin:"vijayawada",destination:"new-delhi",date:"2030-06-15"};
test("unified search returns connected and direct demo journeys",()=>{
  const routes=searchJourneys({...query,maxTransfers:3});
  assert.ok(routes.some(j=>j.transfers===0));
  assert.ok(routes.some(j=>j.transfers>0));
  for(const j of routes) {
    assert.equal(j.dataType,"demo");
    assert.equal(j.segments[0].from,query.origin);
    assert.equal(j.segments.at(-1)?.to,query.destination);
    assert.equal(j.cost,j.segments.reduce((a,s)=>a+s.fare,0));
    assert.equal(j.duration,Math.round((j.arrive-j.depart)/60000));
    assert.equal(localDay(j.depart,byId[query.origin].zone),query.date);
    for(let i=1;i<j.segments.length;i++) {
      assert.equal(j.segments[i-1].to,j.segments[i].from);
      assert.ok(j.segments[i].depart>=j.segments[i-1].arrive);
    }
  }
});
test("filters and passenger totals",()=>{
  const direct=searchJourneys({...query,maxTransfers:0,modes:["Train"],passengers:2});
  assert.ok(direct.length);
  assert.ok(direct.every(j=>j.transfers===0&&j.cost===j.segments[0].fare*2));
  assert.deepEqual(searchJourneys({...query,budget:1}),[]);
  assert.deepEqual(searchJourneys({...query,destination:query.origin}),[]);
  assert.deepEqual(searchJourneys({...query,departAfter:1439,maxTransfers:0}),[]);
});
test("time zones and validation",()=>{
  assert.equal(new Date(localToUtc("2030-06-15",600,"Asia/Kolkata")).toISOString(),"2030-06-15T04:30:00.000Z");
  assert.equal(new Date(localToUtc("2030-06-15",600,"Europe/Paris")).toISOString(),"2030-06-15T08:00:00.000Z");
  assert.ok(searchSchema.safeParse(query).success);
  assert.ok(!searchSchema.safeParse({...query,maxTransfers:99}).success);
  assert.ok(stateSchema.safeParse({}).success);
});
test("disabled providers return no invented services",async()=>{
  assert.deepEqual((await searchProviders(query,["demo"])).journeys,[]);
});

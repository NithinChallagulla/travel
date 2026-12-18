import test from "node:test";
import assert from "node:assert/strict";
import {localToUtc,localDay} from "../lib/travel";
import {searchSchema,stateSchema} from "../lib/state";
import {searchProviders} from "../lib/providers";
test("time zones and validation",()=>{
  const t=localToUtc("2030-06-15",600,"Asia/Kolkata");
  assert.equal(new Date(t).toISOString(),"2030-06-15T04:30:00.000Z");
  assert.equal(localDay(t,"Asia/Kolkata"),"2030-06-15");
  assert.equal(new Date(localToUtc("2030-06-15",600,"Europe/Paris")).toISOString(),"2030-06-15T08:00:00.000Z");
  assert.ok(searchSchema.safeParse({origin:"bus:1",destination:"bus:2",date:"2030-06-15"}).success);
  assert.ok(stateSchema.safeParse({}).success);
});
test("unconfigured supplier never returns invented journeys",async()=>{
  const result=await searchProviders({origin:"bus:1",destination:"bus:2",date:"2030-06-15"});
  assert.deepEqual(result.journeys,[]);
});

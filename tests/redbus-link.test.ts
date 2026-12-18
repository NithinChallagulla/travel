import test from "node:test";
import assert from "node:assert/strict";
import {redbusRouteUrl} from "../lib/redbus-link";

test("links to the public redBus route without state labels",()=>{
  assert.equal(redbusRouteUrl("Vijayawada · Andhra Pradesh","Hyderabad · Telangana"),
    "https://www.redbus.in/bus-tickets/vijayawada-to-hyderabad");
  assert.equal(redbusRouteUrl("","Hyderabad"),undefined);
  assert.equal(redbusRouteUrl("Hyderabad","Hyderabad"),undefined);
});

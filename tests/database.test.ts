import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";
import {createHmac} from "node:crypto";
import {stripeGateway,razorpayGateway} from "../lib/payments";
test("schema migrates idempotently and cascades account data",async()=>{
  const db=new PGlite();
  try {
    const schema=await readFile(new URL("../db/schema.sql",import.meta.url),"utf8");
    await db.exec(schema);await db.exec(schema);
    const id="a2b7245b-51af-4c85-9aef-28bb949d4a93";
    await db.query("INSERT INTO users(id,email,password_hash,name) VALUES($1,$2,$3,$4)",[id,"test@example.com","hash","Test"]);
    await db.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')",["token",id]);
    await db.query("INSERT INTO user_state(user_id,data) VALUES($1,$2)",[id,JSON.stringify({saved:[]})]);
    await db.query("DELETE FROM users WHERE id=$1",[id]);
    assert.equal((await db.query("SELECT * FROM sessions")).rows.length,0);
    assert.equal((await db.query("SELECT * FROM user_state")).rows.length,0);
  } finally {await db.close();}
});
test("webhook adapters reject invalid signatures",()=>{
  process.env.STRIPE_WEBHOOK_SECRET="test-stripe";
  process.env.RAZORPAY_WEBHOOK_SECRET="test-razor";
  const raw='{"type":"test"}',t=String(Math.floor(Date.now()/1000));
  const stripe=createHmac("sha256","test-stripe").update(t+"."+raw).digest("hex");
  const razor=createHmac("sha256","test-razor").update(raw).digest("hex");
  assert.ok(stripeGateway.verifyWebhook(raw,`t=${t},v1=${stripe}`));
  assert.ok(!stripeGateway.verifyWebhook(raw+"x",`t=${t},v1=${stripe}`));
  assert.ok(razorpayGateway.verifyWebhook(raw,razor));
  assert.ok(!razorpayGateway.verifyWebhook(raw,"bad"));
});

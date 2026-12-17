import {NextRequest,NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {stripeGateway,razorpayGateway} from "@/lib/payments";
import {db,databaseReady} from "@/lib/db";
export const runtime="nodejs";
export async function POST(req:NextRequest,ctx:{params:Promise<{gateway:string}>}) {
  const {gateway}=await ctx.params;
  const adapter=gateway==="stripe"?stripeGateway:gateway==="razorpay"?razorpayGateway:null;
  if(!adapter||!databaseReady())return NextResponse.json({error:"Unavailable"},{status:404});
  if(Number(req.headers.get("content-length")??0)>1000000)return NextResponse.json({error:"Too large"},{status:413});
  const raw=await req.text();
  if(raw.length>1000000)return NextResponse.json({error:"Too large"},{status:413});
  const signature=req.headers.get(gateway==="stripe"?"stripe-signature":"x-razorpay-signature")??"";
  if(!adapter.verifyWebhook(raw,signature))return NextResponse.json({error:"Invalid signature"},{status:400});
  try {
    const event=JSON.parse(raw),hash=createHash("sha256").update(raw).digest("hex");
    // Record verified delivery only. Booking confirmation must come from the transport provider.
    await db().query("INSERT INTO payment_events(gateway,event_hash,kind) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      [gateway,hash,String(event.type??event.event??"unknown").slice(0,100)]);
    return NextResponse.json({received:true});
  } catch {return NextResponse.json({error:"Unable to process event"},{status:503});}
}

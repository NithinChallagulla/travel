import {createHmac,timingSafeEqual} from "node:crypto";
// Only call these adapters after an authorized booking provider has issued a
// server-verified quote. The demo network cannot create payable bookings.
export type VerifiedQuote={bookingId:string;amountMinor:number;currency:"INR"|"USD"|"EUR"|"GBP"};
export interface PaymentGateway {
  id:"stripe"|"razorpay";
  createOrder(quote:VerifiedQuote):Promise<Record<string,string>>;
  verifyWebhook(raw:string,signature:string):boolean;
}
function equalHex(a:string,b:string) {
  if(!/^[a-f0-9]+$/i.test(a)||!/^[a-f0-9]+$/i.test(b)||a.length!==b.length) return false;
  return timingSafeEqual(Buffer.from(a,"hex"),Buffer.from(b,"hex"));
}
function validate(q:VerifiedQuote) {
  if(!q.bookingId||!Number.isSafeInteger(q.amountMinor)||q.amountMinor<1) throw Error("Invalid verified quote");
}
export const stripeGateway:PaymentGateway={
  id:"stripe",
  async createOrder(q) {
    validate(q);
    const key=process.env.STRIPE_SECRET_KEY,base=process.env.APP_URL;
    if(!key||!base) throw Error("Stripe is not configured");
    const body=new URLSearchParams({mode:"payment",success_url:base+"/?payment=return",cancel_url:base+"/?payment=cancel",
      "client_reference_id":q.bookingId,"line_items[0][quantity]":"1","line_items[0][price_data][currency]":q.currency.toLowerCase(),
      "line_items[0][price_data][unit_amount]":String(q.amountMinor),"line_items[0][price_data][product_data][name]":"Travel booking"});
    const res=await fetch("https://api.stripe.com/v1/checkout/sessions",{method:"POST",headers:{Authorization:"Bearer "+key,
      "Content-Type":"application/x-www-form-urlencoded","Idempotency-Key":"booking-"+q.bookingId},body,signal:AbortSignal.timeout(10000)});
    const data=await res.json();if(!res.ok||!data.url) throw Error("Stripe order failed");
    return {id:data.id,url:data.url};
  },
  verifyWebhook(raw,signature) {
    const secret=process.env.STRIPE_WEBHOOK_SECRET;if(!secret)return false;
    const parts=signature.split(",").map(p=>p.split("=")),stamp=parts.find(p=>p[0]==="t")?.[1];
    if(!stamp||!Number.isFinite(Number(stamp))||Math.abs(Date.now()/1000-Number(stamp))>300)return false;
    const expected=createHmac("sha256",secret).update(stamp+"."+raw).digest("hex");
    return parts.some(([k,v])=>k==="v1"&&equalHex(expected,v??""));
  }
};
export const razorpayGateway:PaymentGateway={
  id:"razorpay",
  async createOrder(q) {
    validate(q);
    const id=process.env.RAZORPAY_KEY_ID,secret=process.env.RAZORPAY_KEY_SECRET;
    if(!id||!secret)throw Error("Razorpay is not configured");
    const res=await fetch("https://api.razorpay.com/v1/orders",{method:"POST",headers:{
      Authorization:"Basic "+Buffer.from(id+":"+secret).toString("base64"),"Content-Type":"application/json"},
      body:JSON.stringify({amount:q.amountMinor,currency:q.currency,receipt:q.bookingId.slice(0,40)}),signal:AbortSignal.timeout(10000)});
    const data=await res.json();if(!res.ok||!data.id)throw Error("Razorpay order failed");
    return {orderId:data.id,keyId:id};
  },
  verifyWebhook(raw,signature) {
    const secret=process.env.RAZORPAY_WEBHOOK_SECRET;
    return !!secret&&equalHex(createHmac("sha256",secret).update(raw).digest("hex"),signature);
  }
};

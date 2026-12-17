import {NextRequest,NextResponse} from "next/server";
import {cookies} from "next/headers";
import {randomBytes,createHash,timingSafeEqual} from "node:crypto";
import {db,databaseReady} from "@/lib/db";
import {createSession,passwordHash,randomUUID,event} from "@/lib/auth";
export const runtime="nodejs";
type Context={params:Promise<{provider:string}>};
const config={
  google:{authorize:"https://accounts.google.com/o/oauth2/v2/auth",token:"https://oauth2.googleapis.com/token",scope:"openid email profile"},
  github:{authorize:"https://github.com/login/oauth/authorize",token:"https://github.com/login/oauth/access_token",scope:"read:user user:email"}
};
export async function GET(req:NextRequest,ctx:Context) {
  const {provider}=await ctx.params;
  const base=process.env.APP_URL??new URL(req.url).origin;
  const fail=()=>NextResponse.redirect(new URL("/?authError=Social%20sign-in%20could%20not%20be%20completed",base));
  if(provider!=="google"&&provider!=="github"||!databaseReady()) return fail();
  const p=provider as keyof typeof config, c=config[p], prefix=p.toUpperCase();
  const client=process.env[prefix+"_CLIENT_ID"], secret=process.env[prefix+"_CLIENT_SECRET"];
  if(!client||!secret) return fail();
  const jar=await cookies(), redirect=new URL("/api/oauth/"+p,base).toString();
  if(!req.nextUrl.searchParams.has("code")) {
    const state=randomBytes(32).toString("hex"), verifier=randomBytes(32).toString("base64url");
    jar.set("ut_oauth",JSON.stringify({state,verifier,provider:p}),{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/api/oauth",maxAge:600});
    const url=new URL(c.authorize);
    url.search=new URLSearchParams({client_id:client,redirect_uri:redirect,response_type:"code",scope:c.scope,state,
      code_challenge:createHash("sha256").update(verifier).digest("base64url"),code_challenge_method:"S256"}).toString();
    return NextResponse.redirect(url);
  }
  try {
    const raw=jar.get("ut_oauth")?.value;
    jar.delete("ut_oauth");
    if(!raw) return fail();
    const saved=JSON.parse(raw), state=req.nextUrl.searchParams.get("state")??"";
    if(saved.provider!==p||state.length!==saved.state.length||!timingSafeEqual(Buffer.from(state),Buffer.from(saved.state))) return fail();
    const tokenResponse=await fetch(c.token,{method:"POST",headers:{Accept:"application/json","Content-Type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({client_id:client,client_secret:secret,code:req.nextUrl.searchParams.get("code")!,redirect_uri:redirect,code_verifier:saved.verifier}),signal:AbortSignal.timeout(10000)});
    const token=await tokenResponse.json();
    if(!tokenResponse.ok||!token.access_token) return fail();
    const headers={Authorization:"Bearer "+token.access_token,Accept:"application/json","User-Agent":"Unified-Travel"};
    const profile=await fetch(p==="google"?"https://openidconnect.googleapis.com/v1/userinfo":"https://api.github.com/user",{headers,signal:AbortSignal.timeout(10000)}).then(r=>r.json());
    let email:string|undefined;
    if(p==="google"&&profile.email_verified&&(String(profile.email).endsWith("@gmail.com")||profile.hd)) email=profile.email;
    if(p==="github") {
      const emails=await fetch("https://api.github.com/user/emails",{headers,signal:AbortSignal.timeout(10000)}).then(r=>r.json());
      email=Array.isArray(emails)?emails.find(e=>e.primary&&e.verified)?.email:undefined;
    }
    const subject=String(p==="google"?profile.sub??"":profile.id??"");
    if(!subject||!email) return fail();
    const pool=db(), existing=await pool.query("SELECT user_id FROM oauth_accounts WHERE provider=$1 AND subject=$2",[p,subject]);
    let id=existing.rows[0]?.user_id;
    if(!id) {
      const client=await pool.connect();
      try {
        await client.query("BEGIN");
        id=randomUUID();
        // Existing email accounts must use their password. Never link them implicitly.
        await client.query("INSERT INTO users(id,email,password_hash,name) VALUES($1,$2,$3,$4)",[id,email.toLowerCase(),await passwordHash(randomBytes(64).toString("hex")),String(profile.name??email).slice(0,80)]);
        await client.query("INSERT INTO oauth_accounts(provider,subject,user_id) VALUES($1,$2,$3)",[p,subject,id]);
        await client.query("COMMIT");
      } catch { await client.query("ROLLBACK"); return fail(); } finally {client.release();}
    }
    await createSession(id); await event("social_login",{provider:p},id);
    return NextResponse.redirect(new URL("/",base));
  } catch { return fail(); }
}

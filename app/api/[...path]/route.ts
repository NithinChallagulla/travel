import {NextRequest,NextResponse} from "next/server";
import {z} from "zod";
import {db,databaseReady} from "@/lib/db";
import {currentUser,createSession,endSession,event,passwordHash,verifyPassword,rateLimit,randomUUID,revokeOtherSessions} from "@/lib/auth";
import {searchSchema,stateSchema} from "@/lib/state";
import {searchProviders} from "@/lib/providers";
import {byId,places} from "@/lib/travel";
import {assistantReply} from "@/lib/assistant";
import {weatherFor,statusProviders} from "@/lib/live";
import {tflStatus} from "@/lib/tfl";
import {tboReady,tboSupports} from "@/lib/tbo";
import {resolvePlaces,searchPlaces} from "@/lib/catalog";
import {mailReady,sendReset} from "@/lib/mail";
import {randomBytes,createHash} from "node:crypto";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{path:string[]}>};
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
const credentials=z.object({email:z.email().max(254),password:z.string().min(10).max(128),name:z.string().min(2).max(80).optional()});
const ip=(req:NextRequest)=>req.headers.get("x-nf-client-connection-ip")??req.headers.get("x-forwarded-for")?.split(",")[0]??"local";
const supplierClientIp=(req:NextRequest)=>req.headers.get("x-nf-client-connection-ip")??(process.env.NODE_ENV==="development"?process.env.TBO_SERVER_IP:undefined);
function sameOrigin(req:NextRequest) {
  const origin=req.headers.get("origin");
  if(!origin) return false;
  try {
    const expected=process.env.APP_URL ? new URL(process.env.APP_URL).origin : new URL(req.url).origin;
    return new URL(origin).origin===expected;
  } catch { return false; }
}
export async function GET(req:NextRequest,ctx:Context) {
  const action=(await ctx.params).path.join("/");
  try {
    if(action==="locations") {
      const q=req.nextUrl.searchParams.get("q")??"",kind=req.nextUrl.searchParams.get("kind");
      const ids=(req.nextUrl.searchParams.get("ids")??"").split(",").filter(Boolean).slice(0,20);
      if(ids.length)return json({places:await resolvePlaces(ids,supplierClientIp(req))});
      if(q.length>100||kind!=="bus"&&kind!=="flight")return json({places:[]});
      return json({places:await searchPlaces(q,kind,supplierClientIp(req))});
    }
    if(action==="config") {
      let announcement="";
      if(databaseReady()) try {
        const {rows}=await db().query("SELECT value FROM site_settings WHERE key='announcement'");
        announcement=String(rows[0]?.value?.text??"");
      } catch {}
      return json({database:databaseReady(),google:!!(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET),github:!!(process.env.GITHUB_CLIENT_ID&&process.env.GITHUB_CLIENT_SECRET),tbo:tboReady()&&(databaseReady()||process.env.NODE_ENV==="development"),announcement,mail:mailReady()});
    }
    if(action==="session") return json({user:await currentUser()});
    if(action==="tfl/status") {
      try { return json({lines:await tflStatus()}); }
      catch { return json({error:"Transport for London status is unavailable."},503); }
    }
    if(action==="weather") {
      const id=req.nextUrl.searchParams.get("id")??"";
      if(!byId[id]) return json({error:"Unknown place"},400);
      return json({weather:await weatherFor(id)});
    }
    if(action==="status") {
      const provider=statusProviders.find(p=>p.id===req.nextUrl.searchParams.get("provider"));
      const ref=req.nextUrl.searchParams.get("reference");
      if(!provider||!ref||ref.length>100) return json({status:null});
      return json({status:await provider.status(ref)});
    }
    if(action==="state") {
      const user=await currentUser(); if(!user) return json({error:"Sign in required"},401);
      const {rows}=await db().query("SELECT data FROM user_state WHERE user_id=$1",[user.id]);
      return json({state:stateSchema.parse(rows[0]?.data??{})});
    }
    if(action==="reviews") {
      if(!databaseReady()) return json({reviews:[]});
      const {rows}=await db().query("SELECT r.id,r.subject,r.body,r.rating,r.created_at,u.name FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.status='published' ORDER BY r.created_at DESC LIMIT 100");
      return json({reviews:rows});
    }
    if(action==="admin") {
      const user=await currentUser(); if(user?.role!=="admin") return json({error:"Admin access required"},403);
      const [users,events,reviews,counts,settings]=await Promise.all([
        db().query("SELECT id,email,name,role,created_at FROM users ORDER BY created_at DESC LIMIT 200"),
        db().query("SELECT kind,detail,created_at FROM events ORDER BY id DESC LIMIT 200"),
        db().query("SELECT id,subject,body,rating,status FROM reviews ORDER BY created_at DESC LIMIT 200"),
        db().query("SELECT kind,count(*)::int AS count FROM events GROUP BY kind"),
        db().query("SELECT key,value FROM site_settings")
      ]);
      return json({users:users.rows,events:events.rows,reviews:reviews.rows,counts:counts.rows,settings:Object.fromEntries(settings.rows.map(r=>[r.key,r.value])),providers:["tbo"],database:"connected"});
    }
    return json({error:"Not found"},404);
  } catch { return json({error:"Service unavailable. Check database configuration."},503); }
}
export async function POST(req:NextRequest,ctx:Context) {
  const action=(await ctx.params).path.join("/");
  if(!sameOrigin(req)) return json({error:"Invalid origin"},403);
  if(Number(req.headers.get("content-length")??0)>2000000) return json({error:"Request too large"},413);
  try {
    const raw=await req.text(); if(raw.length>2000000) return json({error:"Request too large"},413);
    const body=JSON.parse(raw);
    if(action==="search") {
      const q=searchSchema.parse(body);
      const locationType=(id:string)=>/^(bus:\d+|geo:[A-Za-z0-9_-]{1,160})$/.test(id)?"bus":/^airport:[A-Z]{3}$/.test(id)?"flight":null;
      if(!locationType(q.origin)||locationType(q.origin)!==locationType(q.destination))return json({error:"Choose two locations of the same transport type."},400);
      const resolved=await resolvePlaces([q.origin,q.destination],supplierClientIp(req));
      if(resolved.length!==2)return json({error:"Supplier locations are unavailable."},400);
      if(!byId[q.origin]||!byId[q.destination]||q.origin===q.destination||!Number.isFinite(Date.parse(q.date))||new Date(q.date).toISOString().slice(0,10)!==q.date) return json({error:"Choose two different places and a valid date."},400);
      let disabled:string[]=[];
      if(databaseReady()) try {
        const {rows}=await db().query("SELECT value FROM site_settings WHERE key='providers'");
        if(Array.isArray(rows[0]?.value?.disabled)) disabled=rows[0].value.disabled;
      } catch {}
      const clientIp=supplierClientIp(req);
      let supplierIp=clientIp;
      if(tboReady()&&tboSupports(q)&&supplierIp&&databaseReady()) {
        try {
          if(!await rateLimit("tbo-search:"+supplierIp,30)||!await rateLimit("tbo-global",500))supplierIp=undefined;
        } catch { supplierIp=undefined; }
      } else if(tboReady()&&process.env.NODE_ENV==="production") {
        // Distributed limits protect paid supplier access on serverless instances.
        supplierIp=undefined;
      }
      const result=await searchProviders(q,disabled,supplierIp);
      if(tboReady()&&tboSupports(q)&&!disabled.includes("tbo")&&!supplierIp)result.partial=true;
      if(databaseReady()) {
        try { await event("search",{origin:q.origin,destination:q.destination}); } catch {}
      }
      const sourceStatus=disabled.includes("tbo")?"disabled":!tboReady()?"not_configured":
        !tboSupports(q)?"unsupported":!supplierIp?"limited":result.locationUnavailable?"location_unavailable":
        result.partial?"unavailable":"searched";
      return json({...result,sourceStatus});
    }
    if(action==="assistant") return json(await assistantReply(z.object({message:z.string().min(1).max(1000),budget:z.number().positive().optional()}).parse(body)));
    if(!databaseReady()) return json({error:"Account storage is not configured. Set DATABASE_URL and run the migration."},503);
    if(action==="reset/request") {
      if(!mailReady()) return json({error:"Password recovery is not configured."},503);
      const email=z.email().max(254).parse(body.email).toLowerCase();
      if(!await rateLimit("reset-ip:"+ip(req),10)||!await rateLimit("reset-email:"+email,3))return json({error:"Too many requests."},429);
      const {rows}=await db().query("SELECT id FROM users WHERE email=$1",[email]);
      if(rows[0]) {
        const token=randomBytes(32).toString("hex"),hash=createHash("sha256").update(token).digest("hex");
        await db().query("INSERT INTO password_resets(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '30 minutes')",[hash,rows[0].id]);
        try {await sendReset(email,token);} catch {}
      }
      return json({ok:true});
    }
    if(action==="reset/complete") {
      if(!await rateLimit("reset-complete:"+ip(req),20))return json({error:"Too many requests."},429);
      const v=z.object({token:z.string().regex(/^[a-f0-9]{64}$/),password:z.string().min(10).max(128)}).parse(body);
      const hash=createHash("sha256").update(v.token).digest("hex"),password=await passwordHash(v.password);
      const conn=await db().connect();
      try {
        await conn.query("BEGIN");
        const {rows}=await conn.query("DELETE FROM password_resets WHERE token_hash=$1 AND expires_at>now() RETURNING user_id",[hash]);
        if(!rows[0]) {await conn.query("ROLLBACK");return json({error:"Invalid or expired reset link."},400);}
        await conn.query("UPDATE users SET password_hash=$1 WHERE id=$2",[password,rows[0].user_id]);
        await conn.query("DELETE FROM sessions WHERE user_id=$1",[rows[0].user_id]);
        await conn.query("DELETE FROM password_resets WHERE user_id=$1",[rows[0].user_id]);
        await conn.query("COMMIT");
      } catch(e) {await conn.query("ROLLBACK");throw e;} finally {conn.release();}
      return json({ok:true});
    }
    if(action==="register"||action==="login") {
      const input=credentials.parse(body), email=input.email.toLowerCase();
      if(!await rateLimit("auth:"+ip(req),20)||!await rateLimit("email:"+email,10)) return json({error:"Too many attempts. Try again in 15 minutes."},429);
      if(action==="register") {
        if(!input.name) return json({error:"Name is required"},400);
        const hash=await passwordHash(input.password), id=randomUUID();
        const result=await db().query("INSERT INTO users(id,email,password_hash,name) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING RETURNING id",[id,email,hash,input.name]);
        if(!result.rowCount) return json({error:"Unable to create account with this email."},409);
        await createSession(id); await event("register",{},id);
      } else {
        const {rows}=await db().query("SELECT id,password_hash FROM users WHERE email=$1",[email]);
        const valid=await verifyPassword(input.password,rows[0]?.password_hash??("0".repeat(32)+":"+"0".repeat(128)));
        if(!rows[0]||!valid) return json({error:"Invalid email or password."},401);
        await createSession(rows[0].id); await event("login",{},rows[0].id);
      }
      return json({ok:true});
    }
    if(action==="logout") {await endSession();return json({ok:true});}
    const user=await currentUser(); if(!user) return json({error:"Sign in required"},401);
    if(action==="profile") {
      const v=z.object({name:z.string().trim().min(2).max(80),currentPassword:z.string().max(128).optional(),newPassword:z.string().min(10).max(128).optional()}).parse(body);
      if(v.newPassword) {
        if(!await rateLimit("password-change:"+user.id,10)) return json({error:"Too many attempts."},429);
        const {rows}=await db().query("SELECT password_hash FROM users WHERE id=$1",[user.id]);
        if(!v.currentPassword||!await verifyPassword(v.currentPassword,rows[0].password_hash)) return json({error:"Current password is incorrect."},400);
        await db().query("UPDATE users SET name=$1,password_hash=$2 WHERE id=$3",[v.name,await passwordHash(v.newPassword),user.id]);
        await revokeOtherSessions(user.id);
      } else await db().query("UPDATE users SET name=$1 WHERE id=$2",[v.name,user.id]);
      await event("profile_update",{},user.id);
      return json({ok:true});
    }
    if(action==="state") {
      const state=stateSchema.parse(body);
      await db().query("INSERT INTO user_state(user_id,data) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data,updated_at=now()",[user.id,JSON.stringify(state)]);
      return json({ok:true});
    }
    if(action==="sessions/revoke") {
      await revokeOtherSessions(user.id);
      return json({ok:true});
    }
    if(action==="reviews") {
      const v=z.object({subject:z.string().min(2).max(120),body:z.string().min(5).max(2000),rating:z.number().int().min(1).max(5)}).parse(body);
      await db().query("INSERT INTO reviews(id,user_id,subject,body,rating) VALUES($1,$2,$3,$4,$5)",[randomUUID(),user.id,v.subject,v.body,v.rating]);
      return json({ok:true,status:"pending"});
    }
    if(action==="report") {
      const v=z.object({message:z.string().min(5).max(1000)}).parse(body);
      await event("feedback",v,user.id);return json({ok:true});
    }
    if(action==="admin/moderate") {
      if(user.role!=="admin") return json({error:"Admin access required"},403);
      const v=z.object({id:z.uuid(),status:z.enum(["published","rejected"])}).parse(body);
      await db().query("UPDATE reviews SET status=$1 WHERE id=$2",[v.status,v.id]);
      await event("moderation",v,user.id);return json({ok:true});
    }
    if(action==="admin/settings") {
      if(user.role!=="admin") return json({error:"Admin access required"},403);
      const v=z.discriminatedUnion("key",[
        z.object({key:z.literal("announcement"),value:z.object({text:z.string().max(250)})}),
        z.object({key:z.literal("providers"),value:z.object({disabled:z.array(z.enum(["demo","tfl","flix","tbo"])).max(4)})})
      ]).parse(body);
      await db().query("INSERT INTO site_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now()",[v.key,JSON.stringify(v.value)]);
      await event("settings",{key:v.key},user.id);return json({ok:true});
    }
    if(action==="admin/role") {
      if(user.role!=="admin") return json({error:"Admin access required"},403);
      const v=z.object({id:z.uuid(),role:z.enum(["user","admin"])}).parse(body);
      if(v.id===user.id) return json({error:"You cannot change your own role."},400);
      await db().query("UPDATE users SET role=$1 WHERE id=$2",[v.role,v.id]);
      await event("role_change",v,user.id);return json({ok:true});
    }
    return json({error:"Not found"},404);
  } catch(e) {
    if(e instanceof z.ZodError||e instanceof SyntaxError) return json({error:"Check the submitted fields."},400);
    return json({error:"Service unavailable. Please try again."},503);
  }
}

import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { db } from "./db";
const scrypt = promisify(scryptCallback);
const digest = (token:string) => createHash("sha256").update(token).digest("hex");
export async function passwordHash(password:string) {
  const salt=randomBytes(16).toString("hex");
  const key=await scrypt(password,salt,64) as Buffer;
  return salt+":"+key.toString("hex");
}
export async function verifyPassword(password:string,stored:string) {
  const [salt,key]=stored.split(":");
  if(!salt||!key||key.length!==128) return false;
  const actual=await scrypt(password,salt,64) as Buffer;
  return timingSafeEqual(actual,Buffer.from(key,"hex"));
}
export type Account = {id:string; email:string; name:string; role:"user"|"admin"};
export async function currentUser():Promise<Account|null> {
  const token=(await cookies()).get("ut_session")?.value;
  if(!token||!process.env.DATABASE_URL) return null;
  const {rows}=await db().query("SELECT u.id,u.email,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()",[digest(token)]);
  return rows[0]??null;
}
export async function createSession(id:string) {
  const token=randomBytes(32).toString("hex");
  await db().query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '7 days')",[digest(token),id]);
  (await cookies()).set("ut_session",token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:604800});
}
export async function endSession() {
  const jar=await cookies(), token=jar.get("ut_session")?.value;
  if(token) await db().query("DELETE FROM sessions WHERE token_hash=$1",[digest(token)]);
  jar.delete("ut_session");
}
export async function revokeOtherSessions(id:string) {
  const token=(await cookies()).get("ut_session")?.value;
  if(token) await db().query("DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2",[id,digest(token)]);
}
export async function rateLimit(key:string,limit=10) {
  const {rows}=await db().query(`INSERT INTO rate_limits(key,count,reset_at) VALUES ($1,1,now()+interval '15 minutes')
    ON CONFLICT(key) DO UPDATE SET count=CASE WHEN rate_limits.reset_at<now() THEN 1 ELSE rate_limits.count+1 END,
    reset_at=CASE WHEN rate_limits.reset_at<now() THEN now()+interval '15 minutes' ELSE rate_limits.reset_at END RETURNING count`,[digest(key)]);
  return rows[0].count<=limit;
}
export async function event(kind:string,detail:object,userId?:string) {
  await db().query("INSERT INTO events(user_id,kind,detail) VALUES ($1,$2,$3)",[userId??null,kind,JSON.stringify(detail)]);
}
export {randomUUID};

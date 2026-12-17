export const mailReady=()=>!!(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM&&process.env.APP_URL);
export async function sendReset(email:string,token:string) {
  const base=process.env.APP_URL!;
  const url=base+"/#reset="+encodeURIComponent(token);
  const res=await fetch("https://api.resend.com/emails",{method:"POST",headers:{
    Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json"},
    body:JSON.stringify({from:process.env.EMAIL_FROM,to:[email],subject:"Reset your Unified Travel password",
      text:"Use this link within 30 minutes to reset your password: "+url+"\nIf you did not request this, ignore this email."}),
    signal:AbortSignal.timeout(8000)});
  if(!res.ok) throw Error("Email delivery failed");
}

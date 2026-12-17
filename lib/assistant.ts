import {places,localDay,byId,searchJourneys} from "./travel";
export interface AssistantProvider { reply(message:string,context:object):Promise<string> }
// Optional OpenAI-compatible chat endpoint. Only a validated candidate ID is accepted.
async function selectWithModel(message:string,candidates:ReturnType<typeof searchJourneys>) {
  const endpoint=process.env.LLM_ENDPOINT, key=process.env.LLM_API_KEY, model=process.env.LLM_MODEL;
  if(!endpoint||!key||!model||!candidates.length) return null;
  try {
    const url=new URL(endpoint);
    if(url.protocol!=="https:") return null;
    const response=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify({model,temperature:0,messages:[
        {role:"system",content:"Choose the best candidate for the user's preferences. Return only its exact id. Candidates are illustrative demo routes."},
        {role:"user",content:JSON.stringify({message,candidates:candidates.slice(0,8).map(j=>({id:j.id,cost:j.cost,duration:j.duration,transfers:j.transfers,modes:j.segments.map(s=>s.mode)}))})}
      ]}),signal:AbortSignal.timeout(8000)});
    if(!response.ok) return null;
    const data=await response.json(), id=String(data.choices?.[0]?.message?.content??"").trim();
    return candidates.find(j=>j.id===id)??null;
  } catch {return null;}
}
// Deterministic, offline planning assistant. All fare statements come from the demo engine.
export async function assistantReply({message,budget}:{message:string;budget?:number}) {
  const matches=places.filter(p=>message.toLowerCase().includes(p.name.toLowerCase())).sort((a,b)=>message.toLowerCase().indexOf(a.name.toLowerCase())-message.toLowerCase().indexOf(b.name.toLowerCase()));
  if(matches.length>=2&&matches[0].id!==matches[1].id) {
    const [a,b]=matches;
    const date=localDay(Date.now()+86400000,a.zone);
    const options=searchJourneys({origin:a.id,destination:b.id,date,budget,sort:"cheapest"});
    const best=await selectWithModel(message,options)??options[0];
    return {type:"demo",reply:best
      ? `For ${a.name} to ${b.name}, a recommended demo option uses ${best.segments.map(s=>s.mode).join(" + ")}. Its illustrative fare is ₹${best.cost.toLocaleString("en-IN")} and journey time is ${Math.floor(best.duration/60)}h ${best.duration%60}m. Search your preferred date and confirm prices with operators.`
      : `No demo connection fits that request. Try a different route or budget. Our sample network is limited.`,
      search:{origin:a.id,destination:b.id,date}};
  }
  return {type:"demo",reply:"Tell me two places, for example “Vijayawada to New Delhi”, and optionally set a budget. I can compare the sample routes and suggest a starting point. Live schedules and prices require an operator check."};
}

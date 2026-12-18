"use client";
import {useEffect,useMemo,useRef,useState,type FormEvent,type ReactNode} from "react";
import dynamic from "next/dynamic";
import {ArrowRight,ArrowRightLeft,ArrowLeft,ArrowUpRight,Plane,TrainFront,BusFront,Ship,Car,Footprints,Bike,TramFront,Compass,MapPin,CalendarDays,Users,SlidersHorizontal,Search,ChevronDown,ChevronRight,Bookmark,GitCompareArrows,Map as MapIcon,Menu,X,Sun,Moon,Globe,Clock3,Route,Wallet,Check,Plus,Trash2,Sparkles,MessageCircle,UserRound,ShieldCheck,Heart,Star,Navigation,LocateFixed,Luggage,ClipboardList,LayoutDashboard,LogOut,Settings2,ExternalLink,CalendarPlus,Info,Leaf,Send,RefreshCw,Printer,Share2,Minus,Ticket,Mountain,MapPinned} from "lucide-react";
import {byId,segmentPlace,type Place,type Mode,type Journey,type Search as SearchQuery} from "@/lib/travel";
import {redbusRouteUrl} from "@/lib/redbus-link";
type SourceStatus="disabled"|"not_configured"|"unsupported"|"limited"|"location_unavailable"|"unavailable"|"searched";
const sourceMessages:Partial<Record<SourceStatus,string>>={
  disabled:"The live supplier has been disabled by the site administrator.",
  not_configured:"Live inventory is not connected. The site administrator needs to configure an approved supplier.",
  unsupported:"The configured supplier does not support this search.",
  limited:"Live search is temporarily limited. Please try again later.",
  location_unavailable:"One or both places could not be matched to the live supplier's city list.",
  unavailable:"The live supplier could not complete the search. Please try again later."
};
import {emptyState,stateSchema,journeySchema,type TravelState} from "@/lib/state";
const RouteMap=dynamic(()=>import("./RouteMap"),{ssr:false,loading:()=> <div className="map-loading">Loading map…</div>});
type View="Discover"|"Results"|"Trips"|"Compare"|"Assistant"|"Community"|"Account"|"Admin"|"Guide";
type User={id:string;name:string;email:string;role:"user"|"admin"};
type Config={database:boolean;google:boolean;github:boolean;tbo?:boolean;announcement?:string;mail?:boolean};
type TripType="One way"|"Return"|"Multi-city";
type Leg={origin:string;destination:string;date:string};
const icons:Record<Mode,typeof Plane>={Flight:Plane,Train:TrainFront,Bus:BusFront,Metro:TramFront,Ferry:Ship,Taxi:Car,Car:Car,Walk:Footprints,Cycle:Bike};
const initialDate=()=>new Date(Date.now()+86400000).toISOString().slice(0,10);
const shiftDate=(date:string,n:number)=>new Date(Date.parse(date+"T12:00:00Z")+n*86400000).toISOString().slice(0,10);
const minutes=(time:string)=>time?Number(time.slice(0,2))*60+Number(time.slice(3,5)):undefined;
const initialLeg=():Leg=>({origin:"",destination:"",date:initialDate()});
const destinations=[
  {id:"goa",image:"goa",label:"Goa",tag:"Coastal escape"},
  {id:"agra",image:"india",label:"Agra",tag:"Heritage & culture"},
  {id:"paris",image:"paris",label:"Paris",tag:"City break"},
  {id:"dubai",image:"dubai",label:"Dubai",tag:"Urban adventure"},
  {id:"singapore",image:"singapore",label:"Singapore",tag:"Garden city"}
];
const guideNotes:Record<string,{attractions:string[];tip:string}>={
  goa:{attractions:["Old Goa churches","Panaji Latin Quarter","Goa beaches"],tip:"Check seasonal conditions before planning beach and water activities."},
  agra:{attractions:["Taj Mahal","Agra Fort","Fatehpur Sikri"],tip:"Check official monument opening days and ticket rules before visiting."},
  paris:{attractions:["Eiffel Tower","Louvre Museum","Seine riverfront"],tip:"Reserve timed-entry attractions directly with their operators."},
  dubai:{attractions:["Dubai Creek","Al Fahidi Historical Neighbourhood","Burj Khalifa"],tip:"Plan outdoor time around local temperatures."},
  singapore:{attractions:["Gardens by the Bay","Marina Bay","Singapore Botanic Gardens"],tip:"Check local transit operating hours for late arrivals."}
};
const currencyRates={INR:1,USD:0.012,EUR:0.011,GBP:0.0095};
const fieldNames=["Modes","Estimated price","Duration","Transfers","Wait","Distance","CO₂ estimate","Provider","Availability","Baggage / refund"] as const;
type CompareField=typeof fieldNames[number];
function downloadFile(name:string,content:string,type:string) {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const icalTime=(ms:number)=>new Date(ms).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
const icalText=(s:string)=>s.replace(/\\/g,"\\\\").replace(/\n/g,"\\n").replace(/[,;]/g,c=>"\\"+c);
function calendarJourney(j:Journey) {
  const a=segmentPlace(j.segments[0],"from").name,b=segmentPlace(j.segments.at(-1)!,"to").name;
  downloadFile("journey.ics",["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Unified Travel//EN","BEGIN:VEVENT",
    "UID:"+encodeURIComponent(j.id)+"@unifiedtravel","DTSTAMP:"+icalTime(Date.now()),"DTSTART:"+icalTime(j.depart),
    "DTEND:"+icalTime(j.arrive),"SUMMARY:"+icalText("Journey: "+a+" to "+b),
    "DESCRIPTION:"+icalText("Confirm times and fares with the operator before travel."),
    "END:VEVENT","END:VCALENDAR"].join("\r\n"),"text/calendar");
}
async function api<T=Record<string,unknown>>(path:string,body?:unknown):Promise<T> {
  const res=await fetch("/api/"+path,body===undefined?{cache:"no-store"}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await res.json();
  if(!res.ok) throw Error(data.error??"Something went wrong.");
  return data as T;
}
function Logo() {
  return <span className="brand"><span className="brand-mark"><Compass size={25} strokeWidth={2.2}/></span><span>Unified<span className="brand-light">Travel</span></span></span>;
}
function Modal({title,onClose,children,wide=false}:{title:string;onClose:()=>void;children:ReactNode;wide?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current;el?.showModal();return ()=>el?.close();},[]);
  return <dialog ref={ref} className={"modal "+(wide?"wide":"")} onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20}/></button></div>{children}
  </dialog>;
}
function PlaceField({label,value,kind,onChange}:{label:string;value:string;kind:"bus"|"flight";onChange:(id:string)=>void}) {
  const [text,setText]=useState(byId[value]?.name??"");
  const [open,setOpen]=useState(false),[index,setIndex]=useState(0),[matches,setMatches]=useState<Place[]>([]);
  const [loading,setLoading]=useState(false);
  const id=label.toLowerCase().replaceAll(" ","-");
  useEffect(()=>{if(value)setText(byId[value]?.name??"");},[value]);
  useEffect(()=>{
    if(!open||text.trim().length<2){setMatches([]);setLoading(false);return;}
    const controller=new AbortController();
    setLoading(true);
    const timer=setTimeout(()=>{
      fetch("/api/locations?kind="+kind+"&q="+encodeURIComponent(text),{signal:controller.signal})
        .then(r=>r.json()).then((r:{places:Place[]})=>{if(controller.signal.aborted)return;
          const list=Array.isArray(r.places)?r.places:[];for(const p of list)byId[p.id]=p;
          setMatches(list);setIndex(0);}).catch(()=>{if(!controller.signal.aborted)setMatches([]);})
        .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    },250);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[text,kind,open]);
  function choose(p:Place){byId[p.id]=p;onChange(p.id);setText(p.name);setOpen(false);}
  return <div className="place-field"><label htmlFor={id}>{label}</label>
    <div className="field-input"><MapPin size={19}/><input id={id} role="combobox" aria-expanded={open} aria-controls={id+"-list"} aria-autocomplete="list" value={text}
      placeholder={kind==="flight"?"Airport, city or IATA code":"Search Indian bus city"}
      onFocus={e=>{e.currentTarget.select();setOpen(true);}} onBlur={()=>setTimeout(()=>setOpen(false),150)}
      onChange={e=>{setText(e.target.value);if(value)onChange("");setOpen(true);}}
      onKeyDown={e=>{if(e.key==="Escape")setOpen(false);if(e.key==="ArrowDown"){e.preventDefault();setIndex(i=>Math.min(i+1,Math.max(0,matches.length-1)));}
        if(e.key==="ArrowUp"){e.preventDefault();setIndex(i=>Math.max(0,i-1));}
        if(e.key==="Enter"&&open&&matches[index]){e.preventDefault();choose(matches[index]);}}}/>
    </div>
    {open&&<div className="suggestions" id={id+"-list"} role="listbox">
      {loading?<p>Searching locations…</p>:matches.length?matches.map((p,i)=><button key={p.id} type="button" role="option" aria-selected={index===i} className={index===i?"selected":""} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(p)}>
        <MapPin size={16}/><span><b>{p.name}</b><small>{p.country}</small></span></button>):<p>{text.length<2?"Enter at least two characters.":kind==="bus"?"No matching Indian place.":"No matching airport."}</p>}
    </div>}
  </div>;
}
function ModeIcon({mode,size=17}:{mode:Mode;size?:number}){const Icon=icons[mode];return <Icon size={size}/>;}
export default function TravelApp() {
  const [view,setView]=useState<View>("Discover"),[theme,setTheme]=useState<"light"|"dark">("light");
  const [state,setState]=useState<TravelState>(emptyState),[user,setUser]=useState<User|null>(null);
  const [config,setConfig]=useState<Config>({database:false,google:false,github:false});
  const [ready,setReady]=useState(false),[modal,setModal]=useState<"auth"|"filters"|"map"|"plan"|"traveler"|"review"|"feedback"|"resetRequest"|"resetComplete"|"tfl"|null>(null);
  const [tflLines,setTflLines]=useState<{id:string;name:string;status:string}[]|null>(null);
  const [tflError,setTflError]=useState("");
  const [resetToken,setResetToken]=useState("");
  const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[authMode,setAuthMode]=useState<"login"|"register">("login");
  const [type,setType]=useState<TripType>("One way"),[legs,setLegs]=useState<Leg[]>([{origin:"",destination:"",date:""}]),[returnDate,setReturnDate]=useState("");
  const [passengers,setPassengers]=useState(1),[maxTransfers,setMaxTransfers]=useState(2),[budget,setBudget]=useState(""),[duration,setDuration]=useState("");
  const [searchMode,setSearchMode]=useState<"bus"|"flight">("bus");
  const [sort,setSort]=useState<"best"|"cheapest"|"fastest"|"direct">("best");
  const [flexible,setFlexible]=useState(false),[earliest,setEarliest]=useState(""),[latest,setLatest]=useState("");
  const [results,setResults]=useState<Journey[][]>([]),[queries,setQueries]=useState<SearchQuery[]>([]),[legIndex,setLegIndex]=useState(0);
  const [sourceStatuses,setSourceStatuses]=useState<SourceStatus[]>([]);
  const [compare,setCompare]=useState<Journey[]>([]),[mapJourney,setMapJourney]=useState<Journey|null>(null),[expanded,setExpanded]=useState("");
  const [compareFields,setCompareFields]=useState<CompareField[]>([...fieldNames]),[hiddenFields,setHiddenFields]=useState<CompareField[]>([]);
  const [assistantText,setAssistantText]=useState(""),[chat,setChat]=useState<{who:string;text:string}[]>([]);
  const [reviews,setReviews]=useState<{id:string;subject:string;body:string;rating:number;name:string}[]>([]);
  const [adminData,setAdminData]=useState<{users:Record<string,string>[];events:Record<string,unknown>[];reviews:Record<string,string>[];counts:{kind:string;count:number}[];settings:Record<string,{text?:string;disabled?:string[]}>}|null>(null);
  const [planId,setPlanId]=useState(""),[menu,setMenu]=useState(false),[error,setError]=useState("");
  const [guideId,setGuideId]=useState("goa"),[weather,setWeather]=useState<{temperature:number;wind:number;time:string;source:string}|null|undefined>(undefined);
  const toastTimer=useRef<ReturnType<typeof setTimeout>|null>(null), userRef=useRef<User|null>(null);
  const syncRef=useRef<Promise<unknown>>(Promise.resolve());
  const notify=(msg:string)=>{setNotice(msg);if(toastTimer.current)clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setNotice(""),4000);};
  const money=(amount:number)=>new Intl.NumberFormat(state.prefs.language==="hi"?"hi-IN":"en-IN",{style:"currency",currency:state.prefs.currency,maximumFractionDigits:0}).format(amount*currencyRates[state.prefs.currency]);
  const zone=(p:string|Place)=>typeof p==="string"?byId[p]?.zone??state.prefs.timezone:p.zone;
  const time=(ms:number,p:string|Place)=>new Intl.DateTimeFormat(state.prefs.language==="hi"?"hi-IN":"en-GB",{hour:"2-digit",minute:"2-digit",timeZone:zone(p),hourCycle:"h23"}).format(ms);
  const day=(ms:number,p:string|Place)=>new Intl.DateTimeFormat("en",{month:"short",day:"numeric",timeZone:zone(p)}).format(ms);
  const priceValue=(j:Journey)=>j.priceKnown===false?Infinity:j.cost;
  const journeyMoney=(j:Journey)=>j.priceKnown===false?"Fare unavailable":j.nativeFare
    ?new Intl.NumberFormat("en-GB",{style:"currency",currency:j.nativeFare.currency}).format(j.nativeFare.amount):money(j.cost);
  const elapsed=(min:number)=>`${Math.floor(min/60)}h ${Math.round(min%60)}m`;
  async function loadAccount() {
    const {user}=await api<{user:User|null}>("session");
    let loaded:TravelState;
    if(user) {
      const data=await api<{state:TravelState}>("state");
      loaded=stateSchema.parse(data.state);
    } else {
      try {loaded=stateSchema.parse(JSON.parse(localStorage.getItem("ut-guest")??"{}"));} catch {loaded=emptyState();}
    }
    setState(loaded);userRef.current=user;setUser(user);return loaded;
  }
  useEffect(()=>{
    setLegs(ls=>ls.map(l=>l.date?l:{...l,date:initialDate()}));
    setReturnDate(initialDate());
    setTheme(localStorage.getItem("ut-theme")==="dark"?"dark":"light");
    void Promise.all([api<Config>("config").then(setConfig),loadAccount()]).catch(()=>notify("Account service unavailable. Guest browsing remains available.")).finally(()=>setReady(true));
    const hash=new URLSearchParams(location.hash.slice(1)).get("compare");
    const reset=new URLSearchParams(location.hash.slice(1)).get("reset");
    if(reset&&/^[a-f0-9]{64}$/.test(reset)) {
      setResetToken(reset);setModal("resetComplete");history.replaceState(null,"",location.pathname);
    }
    if(hash) try {
      const list=journeySchema.array().max(4).parse(JSON.parse(decodeURIComponent(hash)));
      if(list.every(j=>j.dataType==="operator"&&j.source==="tbo"&&j.segments.every(s=>segmentPlace(s,"from")&&segmentPlace(s,"to")))) {setCompare(list);setView("Compare");}
    } catch {notify("This comparison link is invalid.");}
  // Initial bootstrap only.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const [,refreshLocations]=useState(0);
  useEffect(()=>{
    if(!ready)return;
    const ids=[...new Set([...state.history.flatMap(q=>[q.origin,q.destination]),...state.favorites.flatMap(k=>k.split("|"))])]
      .filter(id=>/^(airport:[A-Z]{3}|bus:\d+|geo:[A-Za-z0-9_-]{1,160})$/.test(id)&&!byId[id]);
    if(!ids.length)return;
    let cancelled=false;
    void Promise.all(Array.from({length:Math.ceil(ids.length/20)},(_,i)=>
      api<{places:Place[]}>("locations?ids="+encodeURIComponent(ids.slice(i*20,i*20+20).join(",")))))
      .then(groups=>{if(cancelled)return;for(const p of groups.flatMap(g=>g.places))byId[p.id]=p;refreshLocations(n=>n+1);}).catch(()=>{});
    return ()=>{cancelled=true;};
  },[ready,state.history,state.favorites]);
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem("ut-theme",theme);},[theme]);
  useEffect(()=>{
    if(!ready)return;
    const shared=new URLSearchParams(location.hash.slice(1)).get("trip");
    if(!shared)return;
    try {
      const imported=stateSchema.parse(JSON.parse(shared));
      if(imported.plans.length!==1||!imported.saved.every(j=>j.dataType==="operator"&&j.source==="tbo"&&j.segments.every(s=>segmentPlace(s,"from")&&segmentPlace(s,"to"))))throw Error();
      if(confirm("Import this shared trip plan?")) {
        setState(s=>({...s,plans:[{...imported.plans[0],id:crypto.randomUUID()},...s.plans].slice(0,50),
          saved:[...new Map([...imported.saved,...s.saved].map(j=>[j.id,j])).values()].slice(0,100)}));
        setView("Trips");
      }
    } catch {notify("This trip link is invalid.");}
    history.replaceState(null,"",location.pathname);
  // Import shared plans once after account state loads.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[ready]);
  useEffect(()=>{
    if(!ready)return;
    if(!user) {localStorage.setItem("ut-guest",JSON.stringify(state));return;}
    const timer=setTimeout(()=>{
      const owner=user.id;
      syncRef.current=syncRef.current.catch(()=>{}).then(()=>{
        if(userRef.current?.id!==owner)return;
        return api("state",state);
      });
      void syncRef.current.catch(()=>notify("Changes could not be synced. Please retry from Account."));
    },700);
    return ()=>clearTimeout(timer);
  // Account state is persisted after local edits.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[state,ready,user]);
  useEffect(()=>{
    if(!state.prefs.notify||typeof Notification==="undefined"||Notification.permission!=="granted") return;
    const today=new Date().toISOString().slice(0,10);
    if(state.plans.some(p=>p.date===today)&&localStorage.getItem("ut-reminded")!==today) {
      new Notification("Unified Travel",{body:"You have a trip planned for today."});localStorage.setItem("ut-reminded",today);
    }
  },[state.plans,state.prefs.notify]);
  function navigate(next:View) {
    setView(next);setMenu(false);setError("");setExpanded("");window.scrollTo({top:0,behavior:"instant"});
    if(next==="Community")void api<{reviews:typeof reviews}>("reviews").then(d=>setReviews(d.reviews)).catch(e=>notify(e.message));
    if(next==="Admin"&&user?.role==="admin")void api<NonNullable<typeof adminData>>("admin").then(setAdminData).catch(e=>notify(e.message));
  }
  function openGuide(id:string) {
    setGuideId(id);setWeather(undefined);navigate("Guide");
  }
  async function loadWeather() {
    try {const r=await api<{weather:typeof weather}>("weather?id="+encodeURIComponent(guideId));setWeather(r.weather??null);}
    catch {setWeather(null);notify("Weather service unavailable.");}
  }
  function updateState(fn:(s:TravelState)=>TravelState){setState(fn);}
  function setLeg(index:number,field:keyof Leg,value:string){setLegs(old=>old.map((l,i)=>i===index?{...l,[field]:value}:l));}
  async function runSearch(e?:FormEvent,override?:Leg[]) {
    e?.preventDefault();
    const current=override??legs;
    let list:Leg[]=type==="Return"?[current[0],{origin:current[0].destination,destination:current[0].origin,date:returnDate}]:type==="Multi-city"?current:[current[0]];
    if(list.some(l=>!byId[l.origin]||!byId[l.destination]||l.origin===l.destination||!l.date)) {notify("Choose different supported places and a date.");return;}
    if(list.some((l,i)=>i>0&&l.date<list[i-1].date)) {notify("Journey dates must be in order.");return;}
    const qs:SearchQuery[]=list.map(l=>({...l,maxTransfers,passengers,sort,modes:[searchMode==="bus"?"Bus":"Flight"],budget:budget?Number(budget):undefined,maxDuration:duration?Number(duration)*60:undefined,departAfter:minutes(earliest),arriveBefore:minutes(latest)}));
    setBusy(true);setError("");setView("Results");setLegIndex(0);window.scrollTo(0,0);
    try {
      const data=await Promise.all(qs.map(async q=>{
        const dates=flexible?[-1,0,1].map(n=>shiftDate(q.date,n)):[q.date];
        const responses=await Promise.all(dates.map(date=>api<{journeys:Journey[];partial:boolean;sourceStatus:SourceStatus}>("search",{...q,date})));
        const journeys=[...new Map(responses.flatMap(r=>r.journeys).map(j=>[j.id,j])).values()];
        journeys.sort((a,b)=>sort==="cheapest"?priceValue(a)-priceValue(b):sort==="fastest"?a.duration-b.duration:sort==="direct"?a.transfers-b.transfers:(priceValue(a)/100+a.duration/15+a.transfers*25)-(priceValue(b)/100+b.duration/15+b.transfers*25));
        return {journeys:journeys.slice(0,50),partial:responses.some(r=>r.partial),
          sourceStatus:responses.find(r=>r.sourceStatus==="searched")?.sourceStatus??responses[0].sourceStatus};
      }));
      setResults(data.map(d=>d.journeys));setQueries(qs);setSourceStatuses(data.map(d=>d.sourceStatus));
      if(data.some(d=>d.partial))notify("Some transport sources are unavailable or limited.");
      updateState(s=>({...s,history:[...qs,...s.history].slice(0,50)}));
    } catch(err){setResults([]);setSourceStatuses([]);setQueries(qs);setError((err as Error).message);}
    finally {setBusy(false);}
  }
  function toggleSave(j:Journey){
    const exists=state.saved.some(x=>x.id===j.id);
    updateState(s=>({...s,saved:exists?s.saved.filter(x=>x.id!==j.id):[j,...s.saved].slice(0,100)}));
    notify(exists?"Removed from saved journeys":"Journey saved to Trips");
  }
  function toggleCompare(j:Journey){
    if(compare.some(x=>x.id===j.id))setCompare(old=>old.filter(x=>x.id!==j.id));
    else if(compare.length>=4)notify("Compare up to four journeys.");
    else {setCompare(old=>[...old,j]);notify("Added to comparison");}
  }
  function favoriteRoute(origin:string,destination:string) {
    const key=origin+"|"+destination;
    updateState(s=>({...s,favorites:s.favorites.includes(key)?s.favorites.filter(x=>x!==key):[key,...s.favorites].slice(0,100)}));
  }
  function sharePlan(p:TravelState["plans"][number]) {
    if(!confirm("Share the plan name, date, budget, checklist and linked journeys? Notes and expenses will be omitted."))return;
    const shared=stateSchema.parse({plans:[{...p,notes:"",expenses:[]}],saved:state.saved.filter(j=>p.journeyIds.includes(j.id))});
    const url=location.origin+"/#"+new URLSearchParams({trip:JSON.stringify(shared)});
    void navigator.clipboard.writeText(url).then(()=>notify("Trip link copied")).catch(()=>{prompt("Copy trip link",url);});
  }
  async function adminAction(path:string,body:unknown) {
    try {await api(path,body);notify("Administration change saved");navigate("Admin");}
    catch(e){notify((e as Error).message);}
  }
  function openMap(j:Journey){setMapJourney(j);setModal("map");}
  async function authenticate(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError("");
    try {
      await api(authMode,{email:f.get("email"),password:f.get("password"),...(authMode==="register"?{name:f.get("name")}:{})});
      const guest=state, loaded=await loadAccount();
      if((guest.saved.length||guest.plans.length||guest.favorites.length)&&confirm("Merge your guest journeys and plans into this account?")) {
        setState({...loaded,
          saved:[...new Map([...loaded.saved,...guest.saved].map(j=>[j.id,j])).values()].slice(0,100),
          plans:[...new Map([...loaded.plans,...guest.plans].map(p=>[p.id,p])).values()].slice(0,50),
          favorites:[...new Set([...loaded.favorites,...guest.favorites])].slice(0,100)});
      }
      setModal(null);notify("Signed in successfully");
    } catch(err){setError((err as Error).message);}finally{setBusy(false);}
  }
  async function signOut(){try{
    await syncRef.current.catch(()=>{});await api("state",state);
    await api("logout",{});await loadAccount();navigate("Discover");notify("Signed out");
  }catch(e){notify((e as Error).message);}}
  async function sendAssistant(e:FormEvent) {
    e.preventDefault();const message=assistantText.trim();if(!message)return;
    setChat(c=>[...c,{who:"You",text:message}]);setAssistantText("");setBusy(true);
    try {const data=await api<{reply:string}>("assistant",{message,budget:budget?Number(budget):undefined});setChat(c=>[...c,{who:"Planner",text:data.reply}]);}
    catch(err){notify((err as Error).message);}finally{setBusy(false);}
  }
  function shareCompare(){
    const url=location.origin+"/#"+new URLSearchParams({compare:JSON.stringify(compare)}).toString();
    void navigator.clipboard.writeText(url).then(()=>notify("Comparison link copied")).catch(()=>notify("Copy the link from your address bar."));
    history.replaceState(null,"",url);
  }
  function routeLabel(j:Journey){return segmentPlace(j.segments[0],"from").name+" → "+segmentPlace(j.segments.at(-1)!,"to").name;}
  function moveField(index:number,delta:number) {
    setCompareFields(fields=>{const next=[...fields],to=index+delta;if(to<0||to>=next.length)return fields;[next[index],next[to]]=[next[to],next[index]];return next;});
  }
  function fieldValue(field:CompareField,j:Journey):ReactNode {
    switch(field) {
      case "Modes":return j.segments.map(s=>s.mode).join(" + ");
      case "Estimated price":return journeyMoney(j);
      case "Duration":return elapsed(j.duration);
      case "Transfers":return j.transfers;
      case "Wait":return elapsed(j.wait);
      case "Distance":return j.km+" km";
      case "CO₂ estimate":return j.dataType==="operator"?"Unavailable":j.co2+" kg";
      case "Provider":return j.segments.map(s=>s.provider).join(", ");
      case "Availability":return "Check current supplier availability";
      default:return "Check operator";
    }
  }
  function bestField(field:CompareField,j:Journey) {
    const metric=field==="Estimated price"?"cost":field==="Duration"?"duration":field==="Transfers"?"transfers":field==="Wait"?"wait":field==="CO₂ estimate"?"co2":null;
    return !!metric&&compare.length>1&&(metric!=="cost"||j.priceKnown!==false)&&(metric!=="co2"||j.dataType!=="operator")&&
      j[metric]===Math.min(...compare.filter(x=>metric==="cost"?x.priceKnown!==false:metric==="co2"?x.dataType!=="operator":true).map(x=>x[metric]));
  }
  function showMap(j:Journey){return <button className="text-btn" onClick={()=>openMap(j)}><MapIcon size={16}/> Route map</button>;}
  function JourneyCard({j}:{j:Journey}) {
    if(j.dataType!=="operator"||j.source!=="tbo")return null;
    const first=j.segments[0],last=j.segments.at(-1)!;
    const saved=state.saved.some(x=>x.id===j.id), selected=compare.some(x=>x.id===j.id);
    return <article className="journey-card">
      <div className="journey-top"><div className="mode-chips">{j.segments.map((s,i)=><span key={i}><ModeIcon mode={s.mode}/>{s.mode}</span>)}</div><span className="source-tag">TBO live search</span></div>
      <div className="journey-main"><div className="time-block"><strong>{time(j.depart,segmentPlace(first,"from"))}</strong><small>{segmentPlace(first,"from").name} · {day(j.depart,segmentPlace(first,"from"))}</small></div>
        <div className="timeline"><span>{elapsed(j.duration)}</span><div className="timeline-line"/><small>{j.transfers?j.transfers+" transfer"+(j.transfers>1?"s":""):"Direct"}</small></div>
        <div className="time-block"><strong>{time(j.arrive,segmentPlace(last,"to"))}</strong><small>{segmentPlace(last,"to").name} · {day(j.arrive,segmentPlace(last,"to"))}</small></div>
        <div className="price"><strong>{journeyMoney(j)}</strong><small>Supplier fare</small></div></div>
      <div className="card-actions"><button className="text-btn" onClick={()=>{setExpanded(expanded===j.id?"":j.id);updateState(s=>({...s,recent:[j,...s.recent.filter(x=>x.id!==j.id)].slice(0,30)}));}}><ChevronDown size={16}/> {expanded===j.id?"Hide details":"Segment details"}</button>
        {showMap(j)}<span className="spacer"/><button className={"outline "+(selected?"chosen":"")} onClick={()=>toggleCompare(j)}><GitCompareArrows size={16}/>{selected?"Selected":"Compare"}</button>
        <button className={"outline "+(saved?"chosen":"")} onClick={()=>toggleSave(j)}><Bookmark size={16} fill={saved?"currentColor":"none"}/>{saved?"Saved":"Save"}</button></div>
      {expanded===j.id&&<div className="segments">{j.segments.map((s,i)=><div className="segment" key={i}><span className="segment-icon"><ModeIcon mode={s.mode}/></span>
        <div><b>{segmentPlace(s,"from").name} → {segmentPlace(s,"to").name}</b><small>{s.mode} · {time(s.depart,segmentPlace(s,"from"))}–{time(s.arrive,segmentPlace(s,"to"))} · {s.minutes} min · {s.km} km{j.dataType==="operator"?" straight-line":""}</small></div>
        </div>)}
        {j.liveDetails&&<div><p>{j.liveDetails.description}{j.liveDetails.seats!==undefined?" · "+j.liveDetails.seats+" seats reported":""}</p>{j.liveDetails.boarding?.length? <p>Boarding points · {j.liveDetails.boarding.join(", ")}</p>:null}{j.liveDetails.dropping?.length? <p>Dropping points · {j.liveDetails.dropping.join(", ")}</p>:null}<p className="muted">Supplier search result. Availability and price can change. Booking is not enabled.</p></div>}
        <p className="muted">Transfer wait {elapsed(j.wait)} · Check schedules, accessibility, baggage and fares with the operator.</p>
        <button className="text-btn" onClick={()=>calendarJourney(j)}><CalendarPlus size={16}/> Add itinerary to calendar</button></div>}
    </article>;
  }
  const searchBox=<form className="search-panel" onSubmit={runSearch}>
    <div className="trip-types" role="group" aria-label="Transport type">{(["bus","flight"] as const).map(m=><button type="button" key={m} className={searchMode===m?"active":""} onClick={()=>{if(m!==searchMode){setSearchMode(m);setLegs([initialLeg()]);setType("One way");}}}>{m==="bus"?"Buses":"Flights"}</button>)}<button type="button" disabled title="Approved IRCTC access required">Trains · unavailable</button></div>
    <div className="trip-types" role="group" aria-label="Journey type">{(["One way","Return","Multi-city"] as TripType[]).map(t=><button type="button" className={type===t?"active":""} key={t} onClick={()=>{setType(t);if(t!=="Multi-city")setLegs(l=>[l[0]]);}}>{t}</button>)}</div>
    {legs.slice(0,type==="Multi-city"?4:1).map((leg,i)=><div className="search-fields" key={i}>
      <PlaceField key={searchMode+"-origin-"+i} kind={searchMode} label={i?"Origin "+(i+1):"Origin"} value={leg.origin} onChange={v=>setLeg(i,"origin",v)}/>
      <button className="swap" type="button" aria-label="Swap origin and destination" onClick={()=>setLegs(ls=>ls.map((l,n)=>n===i?{...l,origin:l.destination,destination:l.origin}:l))}><ArrowRightLeft size={17}/></button>
      <PlaceField key={searchMode+"-destination-"+i} kind={searchMode} label={i?"Destination "+(i+1):"Destination"} value={leg.destination} onChange={v=>setLeg(i,"destination",v)}/>
      <div className="date-field"><label htmlFor={"date"+i}>Departure</label><div className="field-input"><CalendarDays size={19}/><input id={"date"+i} type="date" value={leg.date} onChange={e=>setLeg(i,"date",e.target.value)} required/></div></div>
      {type==="Return"&&<div className="date-field"><label htmlFor="return-date">Return</label><div className="field-input"><CalendarDays size={19}/><input id="return-date" type="date" value={returnDate} min={leg.date} onChange={e=>setReturnDate(e.target.value)} required/></div></div>}
      {type==="Multi-city"&&i>0&&<button type="button" className="icon-btn" onClick={()=>setLegs(l=>l.filter((_,n)=>n!==i))} aria-label="Remove leg"><Trash2 size={17}/></button>}
    </div>)}
    <div className="search-bottom"><div className="search-options">
      <label className="inline-select"><Users size={17}/><select aria-label="Travellers" value={passengers} onChange={e=>setPassengers(+e.target.value)}>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1} traveller{i?"s":""}</option>)}</select></label>
      <button type="button" className="subtle" onClick={()=>setModal("filters")}><SlidersHorizontal size={16}/> Filters </button>
      {type==="Multi-city"&&legs.length<4&&<button type="button" className="subtle" onClick={()=>setLegs(l=>[...l,{origin:l.at(-1)!.destination,destination:"",date:l.at(-1)!.date}])}><Plus size={16}/> Add leg</button>}
    </div><button className="primary search-btn" disabled={busy}><Search size={19}/>{busy?"Searching…":"Search journeys"}<ArrowRight size={18}/></button></div>
  </form>;
  const navItems:{name:View;icon:typeof Compass}[]=[{name:"Discover",icon:Compass},{name:"Trips",icon:Luggage},{name:"Compare",icon:GitCompareArrows},{name:"Assistant",icon:Sparkles},{name:"Community",icon:MessageCircle}];
  const plan=state.plans.find(p=>p.id===planId);
  return <div className="app-shell">
    <header className="site-header"><button className="logo-button" onClick={()=>navigate("Discover")} aria-label="Unified Travel home"><Logo/></button>
      <nav className={menu?"main-nav open":"main-nav"} aria-label="Main navigation">{navItems.map(({name,icon:Icon})=><button key={name} className={(view===name||view==="Results"&&name==="Discover")?"active":""} onClick={()=>navigate(name)}><Icon size={18}/>{name}{name==="Compare"&&compare.length>0&&<span className="count">{compare.length}</span>}</button>)}</nav>
      <div className="header-actions"><button className="icon-btn theme-btn" onClick={()=>setTheme(t=>t==="light"?"dark":"light")} aria-label="Toggle color theme">{theme==="light"?<Moon size={19}/>:<Sun size={19}/>}</button>
        <button className="account-btn" onClick={()=>{if(user)navigate("Account");else {setAuthMode("login");setError("");setModal("auth");}}}><UserRound size={17}/>{user?user.name.split(" ")[0]:"Sign in"}</button>
        <button className="icon-btn menu-btn" onClick={()=>setMenu(!menu)} aria-label="Toggle navigation"><Menu size={20}/></button></div>
    </header>
    {view==="Discover"?<>
      <section className="hero"><div className="hero-inner"><div className="eyebrow light"><span className="eyebrow-line"/> MULTIMODAL TRAVEL DISCOVERY</div>
        <h1>Every journey,<br/><em>connected.</em></h1><p>Flights, trains, buses and everything between. Find your best route in one search.</p></div></section>
      <div className="container search-wrap">{searchBox}</div>
      <main className="container discover-content">
        {config.announcement&&<div className="info-box"><Info size={18}/>{config.announcement}</div>}
        <div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> EXPLORE</div><h2>Popular destinations</h2><p>Start with a place and discover the ways to get there.</p></div></div>
        <div className="destination-grid">{destinations.map(d=><button className="destination-card" key={d.id} style={{backgroundImage:`linear-gradient(0deg,rgba(12,34,40,.83),transparent 72%),url(/images/${d.image}.webp)`}} onClick={()=>{
          const codes:Record<string,string>={goa:"GOI",agra:"AGR",paris:"CDG",dubai:"DXB",singapore:"SIN"};
          setSearchMode("flight");setLegs([initialLeg()]);setType("One way");setLegIndex(0);
          void api<{places:Place[]}>("locations?ids="+encodeURIComponent("airport:"+codes[d.id])).then(r=>{for(const p of r.places)byId[p.id]=p;setLegs([{...initialLeg(),destination:r.places[0]?.id??""}]);});
          navigate("Discover");notify("Select an origin airport to search flights.");window.scrollTo({top:320,behavior:"smooth"});
        }}><span>{d.tag}</span><strong>{d.label}</strong><ArrowUpRight size={18}/></button>)}</div>
        <div className="mode-banner"><div><div className="eyebrow">ONE SEARCH, MANY MODES</div><h2>Travel your way</h2><p>Compare direct and connected routes together.</p></div>
          <div className="mode-icons">{(["Bus","Flight"] as Mode[]).map(m=><button key={m} onClick={()=>{setSearchMode(m==="Bus"?"bus":"flight");setLegs([initialLeg()]);setType("One way");window.scrollTo({top:200,behavior:"smooth"});}}><ModeIcon mode={m} size={21}/><small>{m}</small></button>)}</div></div>
        <div className="section-row"><h2>Destination guides</h2></div><div className="toolbar">{destinations.map(d=><button className="outline" key={d.id} onClick={()=>openGuide(d.id)}><MapPinned size={16}/>{d.label}</button>)}</div>
      </main>
    </>:<main className="container inner-page">
      {view==="Guide"&&<><button className="text-btn" onClick={()=>navigate("Discover")}><ArrowLeft size={16}/> Discover</button>
        <div className="guide-cover" style={{backgroundImage:`linear-gradient(0deg,rgba(12,34,40,.8),transparent),url(/images/${destinations.find(d=>d.id===guideId)?.image}.webp)`}}><div className="eyebrow light">DESTINATION GUIDE</div><h1>{byId[guideId].name}</h1><p>{byId[guideId].country}</p></div>
        <div className="panel"><h2>Things to explore</h2><ul>{guideNotes[guideId]?.attractions.map(a=><li key={a}>{a}</li>)}</ul><p>{guideNotes[guideId]?.tip}</p>
          <h3>Local connections</h3><p>Search for available services by selecting a bus city or flight airport.</p>
          <button className="primary" onClick={()=>{setType("One way");setSearchMode("flight");setLegs([initialLeg()]);navigate("Discover");}}>Plan a journey</button></div>
        <div className="panel"><h2>Weather</h2>{weather===undefined?<button className="outline" onClick={()=>void loadWeather()}>Check current weather</button>:weather?<p>{weather.temperature}°C · Wind {weather.wind} km/h · {weather.time} · {weather.source}</p>:<p>Weather integration is not configured or is unavailable.</p>}</div>
        <div className="panel"><h2>Travel essentials</h2><p>Verify entry requirements with the destination's official immigration authority before booking.</p>
          <a href={`https://www.openstreetmap.org/?mlat=${byId[guideId].lat}&mlon=${byId[guideId].lng}#map=12/${byId[guideId].lat}/${byId[guideId].lng}`} target="_blank" rel="noreferrer">Explore on OpenStreetMap ↗</a></div>
      </>}
      {view==="Results"&&<><div className="page-title"><button className="text-btn" onClick={()=>navigate("Discover")}><ArrowLeft size={16}/> Discover</button><h1>Journey results</h1><p>Compare routes across available transport sources.</p>{!config.tbo&&<p className="muted">Live Indian bus and flight search requires an approved TBO connection. See the deployment guide.</p>}</div>{searchBox}
        <div className="result-header"><div><div className="eyebrow">TRANSPORT NETWORK</div><h2>{queries[legIndex]?`${byId[queries[legIndex].origin]?.name} → ${byId[queries[legIndex].destination]?.name}`:"Available journeys"}</h2>
          <p>{busy?"Searching transport sources…":sourceStatuses[legIndex]&&sourceStatuses[legIndex]!=="searched"?"Live search unavailable":(results[legIndex]?.length??0)+" journeys found · Check each result for its data source"}</p>
          {queries[legIndex]&&<button className="text-btn" onClick={()=>favoriteRoute(queries[legIndex].origin,queries[legIndex].destination)}><Heart size={16} fill={state.favorites.includes(queries[legIndex].origin+"|"+queries[legIndex].destination)?"currentColor":"none"}/> Favorite route</button>}</div>
          {queries[legIndex]&&byId[queries[legIndex].origin]?.country==="UK"&&<button className="text-btn" onClick={()=>{setTflLines(null);setTflError("");setModal("tfl");void api<{lines:{id:string;name:string;status:string}[]}>("tfl/status").then(r=>setTflLines(r.lines)).catch(()=>setTflError("TfL status is currently unavailable."));}}>London line status</button>}
          <label className="sort-label">Sort by <select value={sort} onChange={e=>{const v=e.target.value as typeof sort;setSort(v);const sorted=[...(results[legIndex]??[])].sort((a,b)=>v==="cheapest"?priceValue(a)-priceValue(b):v==="fastest"?a.duration-b.duration:v==="direct"?a.transfers-b.transfers:(priceValue(a)/100+a.duration/15+a.transfers*25)-(priceValue(b)/100+b.duration/15+b.transfers*25));setResults(r=>r.map((x,i)=>i===legIndex?sorted:x));}}><option value="best">Best overall</option><option value="cheapest">Cheapest</option><option value="fastest">Fastest</option><option value="direct">Fewest transfers</option></select></label></div>
        {queries.length>1&&<div className="tabs">{queries.map((q,i)=><button className={legIndex===i?"active":""} key={i} onClick={()=>setLegIndex(i)}>Leg {i+1}: {byId[q.origin]?.name} → {byId[q.destination]?.name}</button>)}</div>}
        {busy?<div className="skeleton"/>:error?<div className="empty-state">{error}<button className="outline" onClick={()=>void runSearch()}>Retry</button></div>:
          results[legIndex]?.length?results[legIndex].map(j=><JourneyCard key={j.id} j={j}/>):<div className="empty-state"><Route size={30}/><h3>{sourceStatuses[legIndex]&&sourceStatuses[legIndex]!=="searched"?"Live inventory unavailable":"No matching routes"}</h3>
            <p>{sourceMessages[sourceStatuses[legIndex]]??"No offers matched this search. Try fewer filters or another supported city."}</p>
            {queries[legIndex]?.modes?.includes("Bus")&&(()=>{const q=queries[legIndex],a=byId[q.origin],b=byId[q.destination];
              const url=a&&b?redbusRouteUrl(a.name,b.name):undefined;
              return url?<a className="outline" href={url} target="_blank" rel="noopener noreferrer">View route on redBus ↗</a>:null;})()}
            <button className="outline" onClick={()=>{setBudget("");setDuration("");setMaxTransfers(3);setModal("filters");}}>Adjust filters</button></div>}
      </>}
      {view==="Trips"&&<><div className="page-title"><div className="eyebrow">YOUR WORKSPACE</div><h1>My trips</h1><p>Saved journeys, plans and recent searches.</p></div>
        <div className="section-row"><h2>Trip plans</h2><button className="primary" onClick={()=>setModal("plan")}><Plus size={17}/> New plan</button></div>
        {state.plans.length?state.plans.map(p=><div className="panel" key={p.id}><div className="section-row"><div><h3>{p.title}</h3><small>{p.date} · Budget {money(p.budget)}</small></div><button className="outline" onClick={()=>setPlanId(planId===p.id?"":p.id)}>{planId===p.id?"Collapse":"Manage"}</button></div>
          {planId===p.id&&<div className="plan-editor"><h4>Packing checklist</h4>{p.checklist.map((item,i)=><label className="check-row" key={i}><input type="checkbox" checked={item.done} onChange={()=>updateState(s=>({...s,plans:s.plans.map(x=>x.id===p.id?{...x,checklist:x.checklist.map((c,n)=>n===i?{...c,done:!c.done}:c)}:x)}))}/>{item.text}</label>)}
            <form className="inline-form" onSubmit={e=>{e.preventDefault();const f=e.currentTarget,t=String(new FormData(f).get("item")).trim();if(t)updateState(s=>({...s,plans:s.plans.map(x=>x.id===p.id?{...x,checklist:[...x.checklist,{text:t,done:false}]}:x)}));f.reset();}}><input name="item" placeholder="Add packing item" required maxLength={120}/><button className="outline">Add</button></form>
            <h4>Expenses</h4>{p.expenses.map((x,i)=><p key={i}>{x.text} · {money(x.amount)}</p>)}
            <form className="inline-form" onSubmit={e=>{e.preventDefault();const f=e.currentTarget,v=new FormData(f);updateState(s=>({...s,plans:s.plans.map(x=>x.id===p.id?{...x,expenses:[...x.expenses,{text:String(v.get("text")),amount:Number(v.get("amount"))}]}:x)}));f.reset();}}><input name="text" placeholder="Expense" required/><input name="amount" type="number" min="0" step=".01" placeholder="INR amount" required/><button className="outline">Add</button></form>
            <label>Notes<textarea value={p.notes} maxLength={5000} onChange={e=>updateState(s=>({...s,plans:s.plans.map(x=>x.id===p.id?{...x,notes:e.target.value}:x)}))}/></label>
            <h4>Linked journeys</h4>{state.saved.filter(j=>j.dataType==="operator"&&j.source==="tbo").map(j=><label className="check-row" key={j.id}><input type="checkbox" checked={p.journeyIds.includes(j.id)} onChange={()=>updateState(s=>({...s,plans:s.plans.map(x=>x.id===p.id?{...x,journeyIds:x.journeyIds.includes(j.id)?x.journeyIds.filter(id=>id!==j.id):[...x.journeyIds,j.id]}:x)}))}/>{routeLabel(j)}</label>)}
            <div className="toolbar"><button className="outline" onClick={()=>sharePlan(p)}><Share2 size={16}/> Share plan</button><button className="danger" onClick={()=>{updateState(s=>({...s,plans:s.plans.filter(x=>x.id!==p.id)}));setPlanId("");}}>Delete plan</button></div></div>}</div>):<div className="empty-state">Create a plan to organize your budget and packing list.</div>}
        <div className="section-row"><h2>Saved journeys</h2></div>{state.saved.some(j=>j.dataType==="operator"&&j.source==="tbo")?state.saved.filter(j=>j.dataType==="operator"&&j.source==="tbo").map(j=><JourneyCard key={j.id} j={j}/>):<div className="empty-state">Save a journey from search results to see it here.</div>}
        <h2>Recent searches</h2><div className="panel">{state.history.filter(q=>/^(airport:[A-Z]{3}|bus:\d+|geo:[A-Za-z0-9_-]{1,160})$/.test(q.origin)).slice(0,10).map((q,i)=><button className="history-row" key={i} onClick={()=>{setType("One way");setSearchMode(q.origin.startsWith("airport:")?"flight":"bus");setLegs([{origin:q.origin,destination:q.destination,date:q.date}]);navigate("Discover");notify("Search restored.");}}>{byId[q.origin]?.name} → {byId[q.destination]?.name}<small>{q.date}</small></button>)}{!state.history.length&&<p>No searches yet.</p>}</div>
        <h2>Favorite routes</h2><div className="panel">{state.favorites.filter(key=>/^(airport:[A-Z]{3}|bus:\d+|geo:[A-Za-z0-9_-]{1,160})\|/.test(key)).map(key=>{const [a,b]=key.split("|");return <div className="history-row" key={key}><button className="text-btn" onClick={()=>{if(byId[a]&&byId[b]){setType("One way");setSearchMode(a.startsWith("airport:")?"flight":"bus");setLegs([{origin:a,destination:b,date:initialDate()}]);navigate("Discover");}}}>{byId[a]?.name} → {byId[b]?.name}</button><button className="icon-btn" onClick={()=>favoriteRoute(a,b)} aria-label="Remove favorite"><X size={16}/></button></div>;})}{!state.favorites.length&&<p>No favorite routes yet.</p>}</div>
        <h2>Recently viewed</h2>{state.recent.filter(j=>j.dataType==="operator"&&j.source==="tbo").slice(0,5).map(j=><JourneyCard key={j.id} j={j}/>)}{!state.recent.length&&<p className="muted">Open segment details to add a recent journey.</p>}
      </>}
      {view==="Compare"&&<><div className="page-title"><div className="eyebrow">SIDE BY SIDE</div><h1>Journey comparison</h1><p>Compare up to four selected journeys.</p></div>
        {compare.length?<><div className="toolbar"><button className="outline" onClick={shareCompare}><Share2 size={16}/> Share link</button><button className="outline" onClick={()=>window.print()}><Printer size={16}/> Print</button><button className="subtle" onClick={()=>setCompare([])}>Clear</button></div>
          <details className="panel"><summary>Customize comparison fields</summary>{compareFields.map((field,i)=><div className="history-row" key={field}><label className="check-row"><input type="checkbox" checked={!hiddenFields.includes(field)} onChange={()=>setHiddenFields(h=>h.includes(field)?h.filter(x=>x!==field):[...h,field])}/>{field}</label><div className="toolbar"><button className="icon-btn" disabled={!i} aria-label={"Move "+field+" up"} onClick={()=>moveField(i,-1)}>↑</button><button className="icon-btn" disabled={i===compareFields.length-1} aria-label={"Move "+field+" down"} onClick={()=>moveField(i,1)}>↓</button></div></div>)}</details>
          <div className="compare-scroll"><table><thead><tr><th>Journey</th>{compare.map(j=><th key={j.id}>{routeLabel(j)}<button className="icon-btn" onClick={()=>toggleCompare(j)} aria-label="Remove"><X size={15}/></button></th>)}</tr></thead>
            <tbody>{compareFields.filter(f=>!hiddenFields.includes(f)).map(field=><tr key={field}><th>{field}</th>{compare.map(j=><td className={bestField(field,j)?"best-value":""} key={j.id}>{fieldValue(field,j)}</td>)}</tr>)}</tbody></table></div></>:<div className="empty-state"><GitCompareArrows size={32}/><h3>No journeys selected</h3><button className="primary" onClick={()=>navigate("Discover")}>Explore journeys</button></div>}
      </>}
      {view==="Assistant"&&<><div className="page-title"><div className="eyebrow">TRIP PLANNING</div><h1>Travel assistant</h1><p>Get guidance on searching live transport sources.</p></div>
        <div className="panel chat-panel"><div className="chat-log">{!chat.length&&<div className="empty-state"><Sparkles size={28}/><h3>Where would you like to go?</h3><button className="outline" onClick={()=>setAssistantText("Compare Vijayawada to New Delhi")}>Try “Vijayawada to New Delhi”</button></div>}
          {chat.map((c,i)=><div className={"chat-bubble "+(c.who==="You"?"mine":"")} key={i}><b>{c.who}</b><p>{c.text}</p></div>)}</div>
          <form className="inline-form" onSubmit={sendAssistant}><input value={assistantText} onChange={e=>setAssistantText(e.target.value)} maxLength={1000} placeholder="Ask for search guidance…" required/><button className="primary" disabled={busy}><Send size={17}/> Send</button></form></div></>}
      {view==="Community"&&<><div className="page-title"><div className="eyebrow">TRAVELLER NOTES</div><h1>Community</h1><p>Reviews and tips moderated before publication.</p></div><button className="primary" onClick={()=>{if(!user){setAuthMode("login");setModal("auth");}else setModal("review");}}><Plus size={17}/> Write a review</button>
        {reviews.length?reviews.map(r=><div className="panel" key={r.id}><div className="eyebrow">{r.rating} / 5 STARS</div><h3>{r.subject}</h3><p>{r.body}</p><small>By {r.name}</small></div>):<div className="empty-state">No published reviews yet.</div>}</>}
      {view==="Account"&&<><div className="page-title"><div className="eyebrow">PREFERENCES</div><h1>Account settings</h1><p>{user?user.name+" · "+user.email:"Guest settings are saved on this device."}</p></div>
        {user&&<form className="panel form-stack" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,v=new FormData(f);try {
          await api("profile",{name:v.get("name"),...(v.get("newPassword")?{currentPassword:v.get("currentPassword"),newPassword:v.get("newPassword")}:{})});
          await loadAccount();f.reset();notify("Profile updated");
        } catch(err){notify((err as Error).message);}}}>
          <h2>Profile and security</h2><label>Display name<input name="name" defaultValue={user.name} minLength={2} maxLength={80} required/></label>
          <label>Current password (for password changes)<input type="password" name="currentPassword" autoComplete="current-password"/></label>
          <label>New password (optional)<input type="password" name="newPassword" minLength={10} maxLength={128} autoComplete="new-password"/></label>
          <button className="primary">Save profile</button></form>}
        <div className="panel settings-grid"><label>Currency<select value={state.prefs.currency} onChange={e=>updateState(s=>({...s,prefs:{...s.prefs,currency:e.target.value as typeof s.prefs.currency}}))}>{Object.keys(currencyRates).map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Language<select value={state.prefs.language} onChange={e=>updateState(s=>({...s,prefs:{...s.prefs,language:e.target.value as "en"|"hi"}}))}><option value="en">English</option><option value="hi">Hindi number formatting</option></select></label>
          <label>Timezone<select value={state.prefs.timezone} onChange={e=>updateState(s=>({...s,prefs:{...s.prefs,timezone:e.target.value}}))}>{["Asia/Kolkata","Asia/Dubai","Asia/Singapore","Europe/London","Europe/Paris","UTC"].map(z=><option key={z}>{z}</option>)}</select></label>
          <label className="check-row"><input type="checkbox" checked={state.prefs.notify} onChange={async e=>{const checked=e.target.checked;if(checked&&typeof Notification!=="undefined"&&await Notification.requestPermission()!=="granted"){notify("Notifications were not permitted.");return;}updateState(s=>({...s,prefs:{...s.prefs,notify:checked}}));}}/> In-app trip reminders</label>
          <p className="muted">Currency conversions are illustrative. Reminders appear while the app is open.</p></div>
        <div className="section-row"><h2>Saved travellers</h2><button className="outline" onClick={()=>setModal("traveler")}><Plus size={16}/> Add</button></div>
        <div className="panel">{state.travelers.map((t,i)=><div className="history-row" key={i}>{t.name} · {t.category}<button className="icon-btn" onClick={()=>updateState(s=>({...s,travelers:s.travelers.filter((_,n)=>n!==i)}))}><Trash2 size={15}/></button></div>)}{!state.travelers.length&&<p>No travellers saved.</p>}</div>
        <div className="toolbar">{user?<><button className="outline" onClick={()=>void syncRef.current.catch(()=>{}).then(()=>api("state",state)).then(()=>notify("Changes synced")).catch(e=>notify(e.message))}><RefreshCw size={16}/> Sync now</button><button className="outline" onClick={()=>void api("sessions/revoke",{}).then(()=>notify("Other sessions revoked")).catch(e=>notify(e.message))}><ShieldCheck size={16}/> Revoke other sessions</button><button className="outline" onClick={()=>void signOut()}><LogOut size={16}/> Sign out</button>{user.role==="admin"&&<button className="primary" onClick={()=>navigate("Admin")}><LayoutDashboard size={16}/> Admin</button>}</>:<button className="primary" onClick={()=>{setAuthMode("register");setError("");setModal("auth");}}>Create account</button>}
          <button className="outline" onClick={()=>setModal("feedback")}>Send feedback</button></div></>}
      {view==="Admin"&&<><div className="page-title"><div className="eyebrow">ADMINISTRATION</div><h1>Operations dashboard</h1></div>
        {adminData?<><div className="admin-stats">{adminData.counts.map(c=><div className="panel" key={c.kind}><small>{c.kind}</small><h2>{c.count}</h2></div>)}</div>
          <div className="panel"><h2>Users</h2>{adminData.users.map(u=><div className="history-row" key={u.id}><span>{u.name} · {u.email} · {u.role}</span>{u.id!==user?.id&&<button className="outline" onClick={()=>{if(confirm("Change this user's role?"))void adminAction("admin/role",{id:u.id,role:u.role==="admin"?"user":"admin"});}}>{u.role==="admin"?"Make user":"Make admin"}</button>}</div>)}</div>
          <div className="panel"><h2>Provider settings</h2>{[["tbo","TBO live bus and flights"]].map(([id,label])=><label className="check-row" key={id}><input type="checkbox" disabled={!config.tbo} checked={!!config.tbo&&!adminData.settings?.providers?.disabled?.includes(id)} onChange={e=>{const disabled=(adminData.settings?.providers?.disabled??[]).filter(x=>x==="tbo");void adminAction("admin/settings",{key:"providers",value:{disabled:e.target.checked?disabled.filter(x=>x!==id):[...new Set([...disabled,id])]}});}}/> {label}</label>)}<p className="muted">Live supplier access is required.</p></div>
          <div className="panel"><h2>Site announcement</h2><form className="inline-form" onSubmit={e=>{e.preventDefault();const text=String(new FormData(e.currentTarget).get("announcement"));void adminAction("admin/settings",{key:"announcement",value:{text}});setConfig(c=>({...c,announcement:text}));}}><input name="announcement" maxLength={250} defaultValue={adminData.settings?.announcement?.text??""} placeholder="Announcement text"/><button className="primary">Save</button></form></div>
          <div className="panel"><h2>Review moderation</h2>{adminData.reviews.map(r=><div className="history-row" key={r.id}><span>{r.subject} · {r.status}</span>{r.status==="pending"&&["published","rejected"].map(status=><button className="outline" key={status} onClick={()=>void api("admin/moderate",{id:r.id,status}).then(()=>navigate("Admin")).catch(e=>notify(e.message))}>{status}</button>)}</div>)}</div>
          <div className="panel"><h2>Audit events</h2>{adminData.events.slice(0,30).map((e,i)=><p key={i}>{String(e.kind)} · {String(e.created_at)}</p>)}</div></>:<p>Loading admin data…</p>}</>}
    </main>}
    <footer className="site-footer"><div className="container"><Logo/><span>Location data © <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> · Verify travel details with operators.</span><button className="text-btn" onClick={()=>setModal("feedback")}>Feedback</button></div></footer>
    {compare.length>0&&view!=="Compare"&&<button className="compare-float" onClick={()=>navigate("Compare")}><GitCompareArrows size={18}/> Compare ({compare.length}) <ArrowRight size={16}/></button>}
    {notice&&<div className="toast" role="status">{notice}</div>}
    {modal==="tfl"&&<Modal title="London line status" onClose={()=>setModal(null)}><p className="muted">Powered by Transport for London.</p>{tflError?<p>{tflError}</p>:!tflLines?<p>Loading status…</p>:tflLines.map(l=><div className="history-row" key={l.id}><b>{l.name}</b><span>{l.status||"Unknown"}</span></div>)}</Modal>}
    {modal==="auth"&&<Modal title={authMode==="login"?"Sign in":"Create your account"} onClose={()=>{setModal(null);setError("");}}>
      {!config.database&&<div className="info-box"><Info size={18}/> Accounts require a configured PostgreSQL database. Guest browsing works now.</div>}
      <form className="form-stack" onSubmit={authenticate}>{authMode==="register"&&<label>Full name<input name="name" required minLength={2} maxLength={80}/></label>}
        <label>Email<input name="email" type="email" autoComplete="email" required/></label><label>Password<input name="password" type="password" autoComplete={authMode==="login"?"current-password":"new-password"} minLength={10} maxLength={128} required/></label>
        {error&&<p className="error" role="alert">{error}</p>}<button className="primary" disabled={busy||!config.database}>{busy?"Please wait…":authMode==="login"?"Sign in":"Register"}</button></form>
      <div className="toolbar">{(["google","github"] as const).map(p=>config[p]&&<a className="outline" key={p} href={"/api/oauth/"+p}>Continue with {p==="google"?"Google":"GitHub"}</a>)}</div>
      {authMode==="login"&&config.mail&&<button className="text-btn" onClick={()=>{setError("");setModal("resetRequest");}}>Forgot password?</button>}
      <button className="text-btn" onClick={()=>{setAuthMode(authMode==="login"?"register":"login");setError("");}}>{authMode==="login"?"Need an account? Register":"Already registered? Sign in"}</button></Modal>}
    {(modal==="resetRequest"||modal==="resetComplete")&&<Modal title={modal==="resetRequest"?"Reset password":"Choose a new password"} onClose={()=>{setModal(null);setResetToken("");setError("");}}>
      <form className="form-stack" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError("");
        try {
          if(modal==="resetRequest") {
            await api("reset/request",{email:f.get("email")});notify("If the account exists, a reset link has been sent.");
          } else {
            await api("reset/complete",{token:resetToken,password:f.get("password")});setResetToken("");await loadAccount();notify("Password reset. Sign in again.");
          }
          setModal(null);
        } catch(err){setError((err as Error).message);}finally{setBusy(false);}
      }}>
        {modal==="resetRequest"?<label>Email<input name="email" type="email" required/></label>:<label>New password<input name="password" type="password" minLength={10} maxLength={128} autoComplete="new-password" required/></label>}
        {error&&<p className="error">{error}</p>}<button className="primary" disabled={busy}>{busy?"Please wait…":"Continue"}</button>
      </form></Modal>}
    {modal==="filters"&&<Modal title="Journey filters" onClose={()=>setModal(null)}>
      <div className="form-stack">
        <label>Maximum transfers<select value={maxTransfers} onChange={e=>setMaxTransfers(+e.target.value)}>{[0,1,2,3].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
        <label>Maximum total budget (INR)<input type="number" min="1" value={budget} onChange={e=>setBudget(e.target.value)} placeholder="Any budget"/></label>
        <label>Maximum duration (hours)<input type="number" min="1" value={duration} onChange={e=>setDuration(e.target.value)} placeholder="Any duration"/></label>
        <label>Earliest departure<input type="time" value={earliest} onChange={e=>setEarliest(e.target.value)}/></label>
        <label>Latest arrival<input type="time" value={latest} onChange={e=>setLatest(e.target.value)}/></label>
        <label className="check-row"><input type="checkbox" checked={flexible} onChange={e=>setFlexible(e.target.checked)}/> Include one day before and after</label>
        <div className="toolbar"><button className="outline" onClick={()=>{setBudget("");setDuration("");setMaxTransfers(2);setEarliest("");setLatest("");setFlexible(false);}}>Reset</button><button className="primary" onClick={()=>setModal(null)}>Apply filters</button></div></div></Modal>}
    {modal==="map"&&mapJourney&&<Modal title="Journey route" wide onClose={()=>setModal(null)}><p>{routeLabel(mapJourney)}</p><RouteMap journey={mapJourney}/><small>Straight-line route geometry · Map tiles © OpenStreetMap contributors</small></Modal>}
    {modal==="plan"&&<Modal title="Create trip plan" onClose={()=>setModal(null)}><form className="form-stack" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget),id=crypto.randomUUID();updateState(s=>({...s,plans:[{id,title:String(f.get("title")),date:String(f.get("date")),budget:Number(f.get("budget")),checklist:[],expenses:[],journeyIds:[],notes:""},...s.plans]}));setPlanId(id);setModal(null);notify("Trip plan created");}}>
      <label>Plan name<input name="title" required maxLength={120}/></label><label>Start date<input name="date" type="date" defaultValue={initialDate()} required/></label><label>Budget in INR<input name="budget" type="number" min="0" defaultValue="0" required/></label><button className="primary">Create plan</button></form></Modal>}
    {modal==="traveler"&&<Modal title="Add traveller" onClose={()=>setModal(null)}><form className="form-stack" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);updateState(s=>({...s,travelers:[...s.travelers,{name:String(f.get("name")),category:String(f.get("category")) as "Adult"|"Child"|"Senior"}]}));setModal(null);}}>
      <label>Name or nickname<input name="name" maxLength={80} required/></label><label>Category<select name="category"><option>Adult</option><option>Child</option><option>Senior</option></select></label><button className="primary">Save traveller</button></form></Modal>}
    {(modal==="review"||modal==="feedback")&&<Modal title={modal==="review"?"Write a review":"Send feedback"} onClose={()=>{setModal(null);setError("");}}>
      <form className="form-stack" onSubmit={async e=>{e.preventDefault();if(!user){setModal("auth");return;}const f=new FormData(e.currentTarget);try{
        await api(modal==="review"?"reviews":"report",modal==="review"?{subject:f.get("subject"),body:f.get("body"),rating:Number(f.get("rating"))}:{message:f.get("body")});
        setModal(null);notify(modal==="review"?"Review submitted for moderation":"Feedback sent");
      }catch(err){setError((err as Error).message);}}}>
        {!user&&<p>Sign in to submit feedback.</p>}{modal==="review"&&<><label>Subject<input name="subject" minLength={2} maxLength={120} required/></label><label>Rating<select name="rating" defaultValue="5">{[5,4,3,2,1].map(n=><option key={n}>{n}</option>)}</select></label></>}
        <label>Message<textarea name="body" minLength={5} maxLength={1000} required/></label>{error&&<p className="error">{error}</p>}<button className="primary">{user?"Submit":"Sign in"}</button></form></Modal>}
  </div>;
}

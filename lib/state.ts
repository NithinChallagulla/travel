import {z} from "zod";
import {byId} from "./travel";
export const prefsSchema=z.object({
  currency:z.enum(["INR","USD","EUR","GBP"]).default("INR"),
  language:z.enum(["en","hi"]).default("en"), timezone:z.string().max(80).default("Asia/Kolkata"),
  notify:z.boolean().default(false), name:z.string().max(80).default("")
});
const operatorPlace=z.object({id:z.string().regex(/^(tfl|flix|airport|bus|geo):[-a-zA-Z0-9.,_]+$/),name:z.string().max(200),
  country:z.string(),kind:z.enum(["City","Airport","Station","Port"]),lat:z.number().min(-90).max(90),
  lng:z.number().min(-180).max(180),zone:z.string().max(80)}).refine(p=>{
    try {new Intl.DateTimeFormat("en",{timeZone:p.zone});}catch{return false;}
    if(p.id.startsWith("airport:"))return p.kind==="Airport"&&/^airport:[A-Z]{3}$/.test(p.id);
    if(p.id.startsWith("bus:"))return p.kind==="City"&&p.country==="India"&&p.zone==="Asia/Kolkata"&&/^bus:\d+$/.test(p.id);
    if(p.id.startsWith("geo:"))return p.kind==="City"&&p.country==="India"&&p.zone==="Asia/Kolkata"&&/^geo:[A-Za-z0-9_-]{1,160}$/.test(p.id);
    return p.kind==="Station"&&(p.id.startsWith("tfl:")?p.country==="UK"&&p.zone==="Europe/London":p.country==="India"&&p.zone==="Asia/Kolkata");
  });
export const journeySchema=z.object({
  id:z.string().max(1500),segments:z.array(z.object({
    from:z.string(),to:z.string(),mode:z.enum(["Flight","Train","Bus","Metro","Ferry","Taxi","Car","Walk","Cycle"]),
    minutes:z.number(),fare:z.number(),departure:z.number(),provider:z.string(),co2:z.number(),
    depart:z.number(),arrive:z.number(),km:z.number(),
    fromPlace:operatorPlace.optional(),toPlace:operatorPlace.optional()
  })).min(1).max(12),cost:z.number(),duration:z.number(),wait:z.number(),km:z.number(),
  transfers:z.number(),co2:z.number(),depart:z.number(),arrive:z.number(),dataType:z.enum(["demo","operator"]),
  nativeFare:z.object({amount:z.number().nonnegative(),currency:z.literal("GBP")}).optional(),priceKnown:z.boolean().optional(),
  source:z.enum(["tfl","flix","tbo"]).optional(),
  liveDetails:z.object({seats:z.number().int().nonnegative().optional(),description:z.string().max(200),
    boarding:z.array(z.string().max(200)).max(20).optional(),dropping:z.array(z.string().max(200)).max(20).optional()}).optional()
}).refine(j=>j.segments.every(s=>(!!byId[s.from]||s.fromPlace?.id===s.from)&&(!!byId[s.to]||s.toPlace?.id===s.to)),"Unknown journey location");
export const searchSchema=z.object({
  origin:z.string().max(200),destination:z.string().max(200),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  maxTransfers:z.number().int().min(0).max(3).optional(),budget:z.number().positive().optional(),
  maxDuration:z.number().positive().optional(),modes:z.array(z.enum(["Flight","Train","Bus","Metro","Ferry","Taxi","Car","Walk","Cycle"])).max(9).optional(),
  sort:z.enum(["best","cheapest","fastest","direct"]).optional(),passengers:z.number().int().min(1).max(12).optional(),
  departAfter:z.number().int().min(0).max(1439).optional(),arriveBefore:z.number().int().min(0).max(1439).optional()
});
export const stateSchema=z.object({
  prefs:prefsSchema.default({currency:"INR",language:"en",timezone:"Asia/Kolkata",notify:false,name:""}),
  saved:z.array(journeySchema).max(100).default([]),
  favorites:z.array(z.string().max(420)).max(100).default([]),
  history:z.array(searchSchema).max(50).default([]),
  recent:z.array(journeySchema).max(30).default([]),
  travelers:z.array(z.object({name:z.string().min(1).max(80),category:z.enum(["Adult","Child","Senior"])})).max(12).default([]),
  plans:z.array(z.object({id:z.string().max(80),title:z.string().min(1).max(120),date:z.string().max(10),budget:z.number().min(0),
    checklist:z.array(z.object({text:z.string().max(120),done:z.boolean()})).max(50),
    expenses:z.array(z.object({text:z.string().max(120),amount:z.number().min(0)})).max(100),
    journeyIds:z.array(z.string().max(1500)).max(20),notes:z.string().max(5000)
  })).max(50).default([])
});
export type TravelState=z.infer<typeof stateSchema>;
export const emptyState=()=>stateSchema.parse({});

import {byId} from "./travel";
// Live integrations are opt-in. Configure a licensed weather endpoint for production.
export async function weatherFor(id:string) {
  const place=byId[id], endpoint=process.env.WEATHER_ENDPOINT;
  if(!place||!endpoint) return null;
  const url=new URL(endpoint);
  if(url.protocol!=="https:") throw Error("Weather endpoint must use HTTPS");
  url.searchParams.set("latitude",String(place.lat));url.searchParams.set("longitude",String(place.lng));
  url.searchParams.set("current","temperature_2m,weather_code,wind_speed_10m");
  url.searchParams.set("timezone",place.zone);
  if(process.env.WEATHER_API_KEY) url.searchParams.set("apikey",process.env.WEATHER_API_KEY);
  const response=await fetch(url,{next:{revalidate:900},signal:AbortSignal.timeout(8000)});
  if(!response.ok) throw Error("Weather unavailable");
  const data=await response.json();
  return {temperature:data.current?.temperature_2m,code:data.current?.weather_code,wind:data.current?.wind_speed_10m,
    time:data.current?.time,source:"Open-Meteo"};
}
export interface ServiceStatusProvider {
  id:string;
  status(reference:string):Promise<{status:string;updatedAt:string}|null>;
}
// Add contracted flight, rail or bus status adapters here.
export const statusProviders:ServiceStatusProvider[]=[];

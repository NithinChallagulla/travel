// redBus public route pages open in a new tab for the traveller to select a date.
export function redbusRouteUrl(origin:string,destination:string):string|undefined {
  const slug=(name:string)=>name.split(" · ")[0].trim().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  const from=slug(origin),to=slug(destination);
  if(!from||!to||from===to)return undefined;
  return `https://www.redbus.in/bus-tickets/${from}-to-${to}`;
}

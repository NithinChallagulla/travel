"use client";
import {MapContainer,TileLayer,Polyline,CircleMarker,Tooltip,useMap} from "react-leaflet";
import {useEffect} from "react";
import {segmentPlace,type Journey} from "@/lib/travel";
function Fit({points}:{points:[number,number][]}) {
  const map=useMap();
  useEffect(()=>{if(points.length) map.fitBounds(points,{padding:[35,35],maxZoom:11});},[map,points]);
  return null;
}
export default function RouteMap({journey}:{journey:Journey}) {
  const points=[segmentPlace(journey.segments[0],"from"),...journey.segments.map(s=>segmentPlace(s,"to"))].filter(Boolean);
  const coords=points.map(p=>[p.lat,p.lng] as [number,number]);
  return <MapContainer center={coords[0]} zoom={5} className="route-map" scrollWheelZoom={false}>
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
    <Polyline positions={coords} pathOptions={{color:"#087f8c",weight:4}}/>
    {points.map((p,i)=><CircleMarker key={p.id+i} center={coords[i]} radius={7} pathOptions={{color:"#087f8c",fillColor:"#fff8ed",fillOpacity:1}}><Tooltip>{p.name}</Tooltip></CircleMarker>)}
    <Fit points={coords}/>
  </MapContainer>;
}

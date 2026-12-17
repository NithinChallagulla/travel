import type {Metadata} from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";
export const metadata:Metadata={
  title:"Unified Travel | Every journey, connected",
  description:"Discover and compare flights, trains, buses and connected journeys in one place."
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}

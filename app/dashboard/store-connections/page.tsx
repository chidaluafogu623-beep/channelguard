import { Suspense } from "react";
import StoreConnectionsClient from "./store-connections-client";
export default function StoreConnectionsPage(){
 return <Suspense fallback={<main className="dashShell"><p>Loading store connections…</p></main>}><StoreConnectionsClient /></Suspense>;
}

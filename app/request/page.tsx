import type { Metadata } from "next";
import RequestLandingClient from "./request-landing-client";

export const metadata: Metadata = {
  title: "Find what you need | VANTORA",
  description: "Tell VANTORA what product or service you are looking for. Explore relevant offers and connect with businesses when a suitable match is available.",
  alternates: { canonical: "https://channelguard-next.vercel.app/request" },
  openGraph: { title: "Tell VANTORA what you need", description: "Share what you are looking for and discover relevant businesses on VANTORA.", url: "https://channelguard-next.vercel.app/request", siteName: "VANTORA" },
};

export default function RequestPage() {
  return <RequestLandingClient />;
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "VANTORA — Where demand meets business", template: "%s | VANTORA" },
  description: "Discover products and services, share what you need, and connect buyer demand with relevant businesses on VANTORA.",
  metadataBase: new URL("https://channelguard-next.vercel.app"),
  applicationName: "VANTORA",
  openGraph: { type: "website", siteName: "VANTORA", title: "VANTORA — Where demand meets business", description: "Discover offers, post buyer requests and connect with relevant businesses." },
  twitter: { card: "summary", title: "VANTORA — Where demand meets business", description: "Discover offers and connect buyer demand with businesses." },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

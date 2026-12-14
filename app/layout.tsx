import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChannelGuard — Find customers, measure real sales",
  description: "A buyer-demand network connecting customer requests with relevant businesses.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

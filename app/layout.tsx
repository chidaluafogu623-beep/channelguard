import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VANTORA — Where demand meets business",
  description: "A premium customer-acquisition network connecting real buyer demand with relevant businesses.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

import Link from "next/link";
import type { Metadata } from "next";
import AuthForm from "./auth-form";

export const metadata: Metadata = {
  title: "Join or sign in",
  description: "Create a VANTORA buyer or seller account.",
  robots: { index: false, follow: false },
};

export default function AuthPage() {
  return <main className="authShell"><Link className="brand" href="/">VANTORA<span className="brandMark">✦</span></Link><AuthForm /></main>;
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Confirming your VANTORA account…");

  useEffect(() => {
    let active = true;
    const supabase = getSupabaseBrowserClient();
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session && (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED")) {
        setMessage("Email confirmed. Opening your account…");
        router.replace("/dashboard");
      }
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setMessage("We couldn't complete confirmation. Please request a fresh confirmation email and open its link once.");
      else if (data.session) router.replace("/dashboard");
      else setMessage("Your confirmation link may have expired or already been used. Return to sign in, or create a fresh confirmation email.");
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [router]);

  return <main className="authShell"><section className="authCard"><span className="eyebrow">VANTORA ACCOUNT</span><h1>Finishing sign-in</h1><p role="status">{message}</p><Link className="textLink" href="/auth">Return to VANTORA sign in ↗</Link></section></main>;
}

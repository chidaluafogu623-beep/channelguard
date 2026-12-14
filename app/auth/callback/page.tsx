"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Finishing your VANTORA sign-in…");

  useEffect(() => {
    let active = true;
    let finishing = false;
    const supabase = getSupabaseBrowserClient();

    async function finish(session: import("@supabase/supabase-js").Session | null) {
      if (!session || !active || finishing) return;
      finishing = true;
      const metadata = session.user.user_metadata ?? {};
      const requestedPlan = new URLSearchParams(window.location.search).get("plan");
      const validPlan = requestedPlan === "plus" || requestedPlan === "enterprise" || requestedPlan === "campaign_access" ? requestedPlan : null;
      const displayName =
        metadata.display_name ||
        metadata.full_name ||
        metadata.name ||
        session.user.email?.split("@")[0] ||
        "Member";

      const { data: profile } = await supabase
        .from("profiles")
        .select("id,requested_plan")
        .eq("id", session.user.id)
        .maybeSingle();

      if (!profile) {
        const { error: profileError } = await supabase.from("profiles").insert({
          id: session.user.id,
          display_name: displayName,
          account_type: "both",
          requested_plan: validPlan || metadata.requested_plan || "campaign_access",
        });
        if (profileError) {
          if (active) setMessage("Your sign-in succeeded, but your account profile could not be completed. Please return and try again.");
          finishing = false;
          return;
        }
      } else if (validPlan && validPlan !== profile.requested_plan) {
        const { error: planError } = await supabase.from("profiles").update({ requested_plan: validPlan }).eq("id", session.user.id);
        if (planError) {
          if (active) setMessage("Your sign-in succeeded, but we could not save the selected plan. Please open Plans & pricing from your workspace and retry.");
          finishing = false;
          return;
        }
      }

      if (active) {
        setMessage("Signed in. Opening your VANTORA account…");
        router.replace("/dashboard");
        router.refresh();
      }
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session && (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED")) {
        void finish(session);
      }
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setMessage("We couldn't complete sign-in. Please return and try again.");
      else if (data.session) void finish(data.session);
      else setMessage("Sign-in was not completed. Return to VANTORA and try again.");
    });

    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [router]);

  return <main className="authShell"><section className="authCard"><span className="eyebrow">VANTORA ACCOUNT</span><h1>Finishing sign-in</h1><p role="status">{message}</p><Link className="textLink" href="/auth">Return to VANTORA sign in ↗</Link></section></main>;
}

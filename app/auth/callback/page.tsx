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
      const params = new URLSearchParams(window.location.search);
      const requestedPlan = params.get("plan");
      const validPlan = requestedPlan === "plus" || requestedPlan === "enterprise" || requestedPlan === "campaign_access" ? requestedPlan : null;
      const requestedBilling = params.get("billing");
      const requestedRole = params.get("role");
      const requestedNext = params.get("next");
      const referralCode = params.get("ref");
      const nextPath = requestedNext && requestedNext.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/dashboard";
      const validRole = requestedRole === "buyer" || requestedRole === "seller" ? requestedRole : (metadata.account_type === "buyer" || metadata.account_type === "seller" ? metadata.account_type : "both");
      const validBilling = requestedPlan === "plus" && (requestedBilling === "annual" || requestedBilling === "monthly") ? requestedBilling : (metadata.requested_billing_period === "annual" ? "annual" : metadata.requested_billing_period === "monthly" ? "monthly" : null);
      const displayName =
        metadata.display_name ||
        metadata.full_name ||
        metadata.name ||
        session.user.email?.split("@")[0] ||
        "Member";

      const { data: profile } = await supabase
        .from("profiles")
        .select("id,requested_plan,requested_billing_period")
        .eq("id", session.user.id)
        .maybeSingle();

      if (!profile) {
        const { error: profileError } = await supabase.from("profiles").insert({
          id: session.user.id,
          display_name: displayName,
          account_type: validRole,
          requested_plan: validPlan || metadata.requested_plan || "campaign_access",
          requested_billing_period: validBilling || "monthly",
        });
        if (profileError) {
          if (active) setMessage("Your sign-in succeeded, but your account profile could not be completed. Please return and try again.");
          finishing = false;
          return;
        }
      } else if ((validPlan && validPlan !== profile.requested_plan) || (validBilling && validBilling !== profile.requested_billing_period)) {
        const { error: planError } = await supabase.from("profiles").update({ ...(validPlan ? {requested_plan: validPlan} : {}), ...(validBilling ? {requested_billing_period: validBilling} : {}) }).eq("id", session.user.id);
        if (planError) {
          if (active) setMessage("Your sign-in succeeded, but we could not save the selected plan. Please open Plans & pricing from your workspace and retry.");
          finishing = false;
          return;
        }
      }

      if (referralCode && /^[A-Za-z0-9]{6,20}$/.test(referralCode)) {
        const { error: referralError } = await supabase.rpc("attribute_referral_code", { p_code: referralCode.toUpperCase() });
        if (referralError && active) setMessage("Your sign-in succeeded, but referral tracking could not be saved. Opening your account…");
      }

      if (active) {
        setMessage("Signed in. Opening your VANTORA account…");
        router.replace(nextPath);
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

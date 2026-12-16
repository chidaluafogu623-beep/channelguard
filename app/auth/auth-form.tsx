"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AuthForm() {
  const router = useRouter();
  const [mode,setMode] = useState<"signin"|"signup">("signup");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [name,setName] = useState("");
  const [accountType,setAccountType] = useState("both");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [requestedPlan,setRequestedPlan] = useState<"campaign_access"|"plus"|"enterprise">("campaign_access");
  const [billingPeriod,setBillingPeriod] = useState<"monthly"|"annual">("monthly");
  const [nextPath,setNextPath] = useState("/dashboard");
  const [referralCode,setReferralCode] = useState("");
  useEffect(() => { const params = new URLSearchParams(window.location.search); const plan=params.get("plan"); const billing=params.get("billing"); const role=params.get("role"); const next=params.get("next"); const ref=params.get("ref"); if (next && next.startsWith("/") && !next.startsWith("//")) setNextPath(next); if (ref && /^[A-Za-z0-9]{6,20}$/.test(ref)) setReferralCode(ref.toUpperCase()); if (plan === "plus" || plan === "enterprise" || plan === "campaign_access") setRequestedPlan(plan); if (billing === "annual" || billing === "monthly") setBillingPeriod(billing); if (role === "buyer" || role === "seller") setAccountType(role); }, []);

  async function continueWithGoogle() {
    setBusy(true); setMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?plan=${requestedPlan}&billing=${billingPeriod}&role=${accountType}&next=${encodeURIComponent(nextPath)}&ref=${encodeURIComponent(referralCode)}`,
          queryParams: { access_type: "online", prompt: "select_account" },
        },
      });
      if (error) throw error;
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Google sign-in could not start.");
      setBusy(false);
    }
  }

  async function sendPasswordReset() {
    if (!email.trim()) { setMessage("Enter your account email first."); return; }
    setBusy(true); setMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/reset`,
      });
      if (error) throw error;
      setMessage("If an account exists for that email, a password reset link has been sent.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Password reset could not be requested.");
    } finally { setBusy(false); }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      if (mode === "signup") {
        const {data,error} = await supabase.auth.signUp({email,password,options:{data:{display_name:name,account_type:accountType,requested_plan:requestedPlan,requested_billing_period:billingPeriod},emailRedirectTo:`${window.location.origin}/auth/callback?plan=${requestedPlan}&billing=${billingPeriod}&role=${accountType}&next=${encodeURIComponent(nextPath)}&ref=${encodeURIComponent(referralCode)}`}});
        if (error) throw error;
        if (data.user && data.session) {
          const {error:profileError}=await supabase.from("profiles").upsert({id:data.user.id,display_name:name,account_type:accountType,requested_plan:requestedPlan,requested_billing_period:billingPeriod});
          if(profileError) throw profileError;
          if (referralCode) { const {error:referralError}=await supabase.rpc("attribute_referral_code",{p_code:referralCode}); if(referralError) setMessage("Your account was created, but the referral could not be recorded. You can still continue."); }
          router.push(nextPath); router.refresh();
        } else setMessage("Check your email for the VANTORA confirmation link. Your " + (requestedPlan === "plus" ? "VANTORA Plus" : requestedPlan === "enterprise" ? "Enterprise" : "Campaign access") + " selection will be saved when you confirm. Paid features are not activated until billing opens.");
      } else {
        const {data,error} = await supabase.auth.signInWithPassword({email,password});
        if (error) throw error;
        if (referralCode) { const {error:referralError}=await supabase.rpc("attribute_referral_code",{p_code:referralCode}); if(referralError) setMessage("Signed in, but the referral could not be recorded."); }
        router.push(nextPath); router.refresh();
      }
    } catch (err) { setMessage(err instanceof Error ? err.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  return <section className="authCard"><span className="eyebrow">YOUR VANTORA ACCOUNT</span><h1>{mode==="signup"?"Join the network":"Welcome back"}</h1><p>Use one account to discover offers or prepare your business for customer acquisition.</p>{requestedPlan!=="campaign_access"&&<div className="selectedPlanNotice"><strong>{requestedPlan==="plus"?"VANTORA Plus":"Enterprise"} selected</strong><span>Your selection will be saved to your account. {billingPeriod === "annual" ? "Annual plan selected: ₦200,000/year (target price)." : "Monthly plan selected: ₦20,000/month (target price)."} Billing is disabled; no payment will be collected.</span></div>}<button type="button" className="secondaryButton" onClick={continueWithGoogle} disabled={busy}><span className="googleG" aria-hidden="true">G</span>{busy?"Please wait…":"Continue with Google"}</button><div className="authDivider"><span>or use email</span></div><form onSubmit={submit} className="stackForm">{mode==="signup"&&<label>Your name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2}/></label>}<label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} autoComplete={mode==="signup"?"new-password":"current-password"}/></label>{mode==="signup"&&<label>I am here as<select value={accountType} onChange={e=>setAccountType(e.target.value)}><option value="both">Buyer and seller</option><option value="buyer">Buyer</option><option value="seller">Seller</option></select></label>}<button className="primaryButton" disabled={busy}>{busy?"Please wait…":mode==="signup"?"Create account":"Sign in"}</button></form>{mode==="signin"&&<button type="button" className="textButton" onClick={()=>void sendPasswordReset()} disabled={busy}>Forgot password?</button>}{message&&<p className="formMessage" role="status">{message}</p>}<button className="textButton" onClick={()=>{setMode(mode==="signup"?"signin":"signup");setMessage("");}}>{mode==="signup"?"Already registered? Sign in":"New to VANTORA? Create an account"}</button></section>;
}

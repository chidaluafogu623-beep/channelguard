"use client";
import Link from "next/link";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function PasswordResetPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function updatePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirm) { setMessage("The passwords do not match."); return; }
    if (password.length < 8) { setMessage("Use at least 8 characters."); return; }
    setBusy(true); setMessage("");
    try {
      const { error } = await getSupabaseBrowserClient().auth.updateUser({ password });
      if (error) throw error;
      setMessage("Your password has been updated. You can now sign in.");
      setTimeout(() => router.replace("/auth"), 900);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Password could not be updated.");
    } finally { setBusy(false); }
  }

  return <main className="authShell"><Link className="brand" href="/">VANTORA<span className="brandMark">✦</span></Link><section className="authCard"><span className="eyebrow">ACCOUNT SECURITY</span><h1>Choose a new password</h1><form className="stackForm" onSubmit={updatePassword}><label>New password<input type="password" autoComplete="new-password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required /></label><label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={e=>setConfirm(e.target.value)} required /></label><button className="primaryButton" disabled={busy}>{busy?"Updating…":"Update password"}</button></form>{message&&<p className="formMessage" role="status">{message}</p>}</section></main>;
}

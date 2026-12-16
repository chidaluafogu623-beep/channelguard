"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Message = { role: "user" | "assistant"; content: string };

export default function BusinessAssistantClient() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [asking, setAsking] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    getSupabaseBrowserClient().auth.getUser().then(({ data, error: authError }) => {
      if (authError || !data.user) router.replace("/auth");
      else setLoading(false);
    }).catch(() => router.replace("/auth"));
    return () => abortRef.current?.abort();
  }, [router]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, asking]);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (!text || asking || loading) return;
    const nextMessages: Message[] = [...messages, { role: "user", content: text }];
    setMessages([...nextMessages, { role: "assistant", content: "" }]);
    setQuestion("");
    setError("");
    setAsking(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const { data: sessionData, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (sessionError || !accessToken) throw new Error("Your session expired. Sign in again.");
      const response = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + accessToken },
        body: JSON.stringify({ messages: nextMessages.slice(-12) }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "VANTORA AI could not answer right now.");
      }
      if (!response.body) throw new Error("The AI response stream was unavailable.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";
      let done = false;
      while (!done) {
        const chunk = await reader.read();
        done = chunk.done;
        buffer += decoder.decode(chunk.value || new Uint8Array(), { stream: !done });
        const events = buffer.split("\\n\\n");
        buffer = events.pop() || "";
        for (const eventBlock of events) {
          for (const line of eventBlock.split("\\n")) {
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            const parsed = JSON.parse(payload);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (typeof delta === "string" && delta) {
              answer += delta;
              setMessages([...nextMessages, { role: "assistant", content: answer }]);
            }
            if (parsed.error?.message) throw new Error(parsed.error.message);
          }
        }
      }
      if (!answer.trim()) throw new Error("VANTORA AI returned an empty answer. Please try again.");
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setMessages(nextMessages);
      setError(err instanceof Error ? err.message : "The assistant could not respond.");
    } finally {
      setAsking(false);
      abortRef.current = null;
    }
  }

  function stop() { abortRef.current?.abort(); setAsking(false); }

  return <main className="dashShell">
    <nav className="nav workspaceNav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="workspaceNavActions"><a className="textLink" href="/dashboard">Back to workspace ↗</a></div></nav>
    <section className="dashIntro"><span className="eyebrow">VANTORA AI</span><h1>Your business thinking partner.</h1><p>Ask questions, explore marketing ideas, diagnose problems and get practical recommendations based on your VANTORA business activity.</p></section>
    <section className="dashGrid">
      <div className="dashPanel">
        <h2>Chat with VANTORA AI</h2>
        <p className="finePrint">AI-generated responses use your recent VANTORA catalogue, campaign, connection and sales-report data. VANTORA AI can advise and analyse; it will not change account data without a separate permission flow.</p>
        <div className="assistantChat" aria-live="polite">
          {!messages.length && <div className="assistantWelcome"><strong>What are we working on today?</strong><p>Ask about customer acquisition, product positioning, a campaign that's not performing, pricing, or your next business priority.</p><div className="assistantPrompts"><button type="button" className="secondaryButton" onClick={() => setQuestion("Review my business and tell me the three most important things I should improve first.")}>Review my business</button><button type="button" className="secondaryButton" onClick={() => setQuestion("Create a practical customer acquisition plan for my current offers and target market.")}>Build a customer acquisition plan</button><button type="button" className="secondaryButton" onClick={() => setQuestion("Analyse my campaigns and tell me what could be stopping them from working.")}>Diagnose my campaigns</button></div></div>}
          {messages.map((message, index) => <article className={message.role === "user" ? "assistantChatMessage userMessage" : "assistantChatMessage aiMessage"} key={index}><strong>{message.role === "user" ? "You" : "VANTORA AI"}</strong><p>{message.content || (asking && index === messages.length - 1 ? "Thinking…" : "")}</p></article>)}
          {asking && <div className="assistantTyping" role="status">VANTORA AI is thinking and writing…</div>}
          <div ref={bottomRef}/>
        </div>
        {error && <p className="formMessage" role="alert">{error}</p>}
        <form className="stackForm assistantComposer" onSubmit={ask}>
          <label htmlFor="assistant-question">Your message</label>
          <textarea id="assistant-question" rows={3} maxLength={5000} value={question} onChange={event => setQuestion(event.target.value)} placeholder="Tell VANTORA what you're trying to achieve or what isn't working…" disabled={loading || asking}/>
          <div className="inlineActions"><button className="primaryButton" type="submit" disabled={loading || asking || !question.trim()}>{asking ? "VANTORA is responding…" : "Send message"}</button>{asking && <button className="miniAction" type="button" onClick={stop}>Stop</button>}{messages.length > 0 && !asking && <button className="miniAction mutedAction" type="button" onClick={() => { setMessages([]); setError(""); }}>New conversation</button>}</div>
        </form>
        {loading && <p className="emptyState">Connecting securely to your VANTORA workspace…</p>}
      </div>
      <aside className="dashPanel"><h2>What VANTORA AI can help with</h2><div className="assistantInsights"><article className="activityItem"><strong>Customer acquisition</strong><p>Positioning, audience selection, channels and practical acquisition plans.</p></article><article className="activityItem"><strong>Offer improvement</strong><p>Product descriptions, pricing considerations, checkout readiness and differentiation.</p></article><article className="activityItem"><strong>Marketing analysis</strong><p>Campaign diagnostics, messaging ideas and realistic next experiments.</p></article><article className="activityItem"><strong>Business operations</strong><p>Store setup, catalogue quality, workflow gaps and prioritisation.</p></article></div><p className="finePrint">AI advice is not a guarantee of sales. Confirm important business, legal and financial decisions before acting.</p></aside>
    </section>
  </main>;
}

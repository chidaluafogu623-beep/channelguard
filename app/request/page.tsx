import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Find what you need | VANTORA",
  description: "Tell VANTORA what product or service you are looking for. Explore relevant offers and connect with businesses when a suitable match is available.",
  alternates: { canonical: "https://channelguard-next.vercel.app/request" },
  openGraph: { title: "Tell VANTORA what you need", description: "Share what you are looking for and discover relevant businesses on VANTORA.", url: "https://channelguard-next.vercel.app/request", siteName: "VANTORA" },
};

export default function RequestPage() {
  return (
    <main className="discoverShell">
      <nav className="nav">
        <a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a>
        <div className="navLinks">
          <a href="/discover">Explore offers</a>
          <a href="/demand">Buyer demand</a>
          <a className="navCta" href="/auth?role=buyer&next=%2Frequest%2Fnew">Join as a buyer ↗</a>
        </div>
      </nav>
      <section className="dashIntro">
        <span className="eyebrow">BUYER REQUESTS · FREE TO USE</span>
        <h1>Tell us what you need. Find businesses that can help.</h1>
        <p>Describe the product or service you are looking for, your preferred market and (if you want) your budget. VANTORA can compare your request with relevant published offers and help you connect with businesses when a suitable match is available.</p>
        <div className="heroActions">
          <a className="primaryButton" href="/auth?role=buyer&next=%2Frequest%2Fnew">Post a free buyer request ↗</a>
          <a className="secondaryButton" href="/discover">Browse published offers ↗</a>
        </div>
        <p className="finePrint">Buyer requests are free. You do not pay VANTORA to look for products or contact sellers. You will need to create an account so you can receive and manage replies.</p>
      </section>
      <section className="section">
        <div className="sectionIntro"><span className="eyebrow">HOW IT WORKS</span><h2>A request that businesses can actually respond to.</h2></div>
        <div className="editorialSteps">
          <article className="editorialStep"><span>01</span><div><h3>Describe what you want</h3><p>Tell us the product or service, category, location or market, and optional budget.</p></div><b aria-hidden="true">↗</b></article>
          <article className="editorialStep"><span>02</span><div><h3>Review relevant offers</h3><p>VANTORA checks published offers against your request. If there is no suitable offer yet, your request can remain open.</p></div><b aria-hidden="true">↗</b></article>
          <article className="editorialStep"><span>03</span><div><h3>Connect and decide</h3><p>Review seller information and decide whether to contact or buy. You choose whether to proceed.</p></div><b aria-hidden="true">↗</b></article>
        </div>
      </section>
      <section className="join">
        <span className="eyebrow">START WITH WHAT YOU NEED</span>
        <h2>Post a request without paying a buyer fee.</h2>
        <p>VANTORA helps people discover relevant businesses and make buyer-seller connections. A match is not a guarantee that a product is available or that a purchase will happen; confirm details directly with the seller.</p>
        <a className="primaryButton" href="/auth?role=buyer&next=%2Frequest%2Fnew">Create a buyer account ↗</a>
      </section>
      <footer><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><span>Where demand meets business.</span></footer>
    </main>
  );
}

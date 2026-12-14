const steps = [
  { number: "01", title: "Tell us what you need", text: "Buyers describe the product or service they are looking for, their budget, and where they need it." },
  { number: "02", title: "Get relevant offers", text: "ChannelGuard connects genuine requests with sellers whose offers fit the requirements." },
  { number: "03", title: "Track real outcomes", text: "Sellers can distinguish visits, enquiries, orders, and completed purchases instead of treating every click as a sale." },
];

export default function Home() {
  return (
    <main>
      <nav className="nav"><a className="brand" href="/">channel<span>guard</span></a><div className="navLinks"><a href="#how-it-works">How it works</a><a href="#for-businesses">For businesses</a><a className="navCta" href="#join-pilot">Join the pilot</a></div></nav>
      <section className="hero">
        <div className="eyebrow"><span className="pulse" /> BUYER DEMAND, NOT EMPTY CLICKS</div>
        <h1>Stop chasing customers.<br/><span>Meet people already looking.</span></h1>
        <p className="heroText">ChannelGuard connects real buyer requests with relevant businesses — then helps track what happens after the introduction.</p>
        <div className="heroActions"><a className="primaryButton" href="#join-pilot">Explore the pilot <span>↗</span></a><a className="secondaryButton" href="#how-it-works">See how it works</a></div>
        <p className="finePrint">No promise of guaranteed sales. Just clearer connections and honest outcome tracking.</p>
        <div className="signalCard"><div className="signalTop"><span>THE CHANNELGUARD LOOP</span><span className="liveDot">● PILOT DESIGN</span></div><div className="signalFlow"><div><b>01</b><strong>Buyer need</strong><small>Clear request</small></div><i>→</i><div><b>02</b><strong>Smart match</strong><small>Relevant offers</small></div><i>→</i><div><b>03</b><strong>Real outcome</strong><small>Verified status</small></div></div></div>
      </section>
      <section className="section" id="how-it-works"><div className="sectionIntro"><span className="eyebrow">A BETTER WAY TO CONNECT</span><h2>Built around what buyers actually want.</h2></div><div className="steps">{steps.map((step) => <article className="step" key={step.number}><span>{step.number}</span><h3>{step.title}</h3><p>{step.text}</p></article>)}</div></section>
      <section className="businessBand" id="for-businesses"><div><span className="eyebrow">FOR SELLERS</span><h2>Your product deserves more than another listing.</h2><p>Bring your existing store or checkout link. The pilot is being designed to help businesses understand buyer interest and track referrals transparently.</p></div><div className="bandNote"><strong>Start with what you have.</strong><span>Shopify · Selar · WooCommerce · Your own website · No store yet</span></div></section>
      <section className="join" id="join-pilot"><span className="eyebrow">EARLY PILOT</span><h2>Help shape a more accountable customer network.</h2><p>Buyer and seller pilot registration will open after the core matching and privacy controls are ready.</p><span className="comingSoon">PILOT REGISTRATION COMING SOON</span></section>
      <footer><a className="brand" href="/">channel<span>guard</span></a><span>Built for meaningful connections, measured honestly.</span></footer>
    </main>
  );
}

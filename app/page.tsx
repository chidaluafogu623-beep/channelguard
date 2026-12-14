import Link from "next/link";
const steps = [
  { number: "01", title: "Share what you sell", text: "Bring a product, service, course or digital offer. Keep the store you already use — VANTORA is designed to work alongside it." },
  { number: "02", title: "Reach relevant demand", text: "Campaigns are built around buyer needs, market fit and qualified opportunities — not empty impressions." },
  { number: "03", title: "Measure what matters", text: "Follow referrals, enquiries and reported orders separately. Buyer-confirmed outcomes are clearly distinguished from clicks." },
];

export default function Home() {
  return (
    <main>
      <nav className="nav"><Link className="brand" href="/">VANTORA<span className="brandMark">✦</span></Link><div className="navLinks"><a href="#how-it-works">How it works</a><a href="/pricing">Pricing</a><a href="/discover">Explore</a><a href="/demand">Buyer demand</a><a className="navCta" href="/auth">Enter VANTORA ↗</a></div></nav>
      <section className="hero">
        <div className="eyebrow"><span className="pulse" /> CUSTOMER ACQUISITION, REIMAGINED</div>
        <h1>Your next customer<br/><span>is closer than you think.</span></h1>
        <p className="heroText">VANTORA helps businesses reach people already looking for what they offer — connecting buyer demand to relevant businesses and making outcomes easier to measure.</p>
        <div className="heroActions"><a className="primaryButton" href="/auth?role=seller">I sell products or services ↗</a><a className="secondaryButton" href="/auth?role=buyer">I am looking to buy ↗</a></div><p className="finePrint">Buyers can browse and post requests without paying a seller subscription.</p>
        <p className="finePrint">No guaranteed-sales claims. Clearer acquisition, transparent tracking and measurable progress.</p>
        <div className="signalCard"><div className="signalTop"><span>THE VANTORA ADVANTAGE</span><span className="liveDot">● BUILT AROUND DEMAND</span></div><div className="signalFlow"><div><b>01</b><strong>Buyer intent</strong><small>Real needs</small></div><i>→</i><div><b>02</b><strong>Relevant reach</strong><small>Better matches</small></div><i>→</i><div><b>03</b><strong>Measured results</strong><small>Clear outcomes</small></div></div></div>
      </section>
      <section className="section" id="how-it-works"><div className="sectionIntro"><span className="eyebrow">A MORE ACCOUNTABLE WAY TO GROW</span><h2>Less guesswork. More meaningful connections.</h2><p className="sectionLead">VANTORA connects two sides of the market: people looking for something and businesses ready to provide it.</p></div><div className="editorialSteps">{steps.map((step) => <article className="editorialStep" key={step.number}><span>{step.number}</span><div><h3>{step.title}</h3><p>{step.text}</p></div><b aria-hidden="true">↗</b></article>)}</div></section>
      <section className="businessBand" id="for-businesses"><div><span className="eyebrow">YOUR BUSINESS. YOUR CUSTOMERS.</span><h2>Keep your store. Change how you find customers.</h2><p>Use your existing Shopify, Selar, WooCommerce or website checkout. VANTORA is designed to help bring relevant demand to your business without forcing you to rebuild your store.</p></div><div className="bandNote"><strong>One acquisition network.</strong><span>Physical products · Digital products · Services · Courses · Ecommerce · Independent businesses</span></div></section>
      <section className="pricingPreview"><div><span className="eyebrow">SIMPLE COMMERCIAL MODEL</span><h2>Pay for customer acquisition, not a place in a directory.</h2><p>Businesses will choose pay-as-you-go campaigns or a subscription with additional tools, capacity and priority features. Buyers can discover and request products without a seller subscription.</p></div><div className="homePlanRows"><a href="/campaigns"><span>PAY AS YOU GO</span><strong>Campaign access</strong><small>Prepare a campaign and review its cost before launch.</small><b>Learn how it works ↗</b></a><details><summary><span>SUBSCRIPTION</span><strong>VANTORA Plus</strong><small>Ongoing tools, added capacity and deeper reporting</small></summary><p>Plus is designed for businesses that want a more consistent acquisition workflow. Paid access will open when subscription billing is ready.</p><a className="textLink" href="/pricing">View Plus details ↗</a></details></div><a className="textLink" href="/pricing">Explore all plans ↗</a><p className="finePrint">Public billing is not enabled yet. No payment is collected on this pilot site.</p></section>
      <section className="join"><span className="eyebrow">JOIN THE NETWORK</span><h2>Whether you are buying or selling, start here.</h2><p>Discover published offers, post a buyer request, or bring your business to the network. Sellers keep their existing checkout; buyers do not need a paid subscription.</p><div className="heroActions"><a className="primaryButton" href="/auth?role=buyer">Join as a buyer ↗</a><a className="secondaryButton" href="/auth?role=seller">Join as a seller ↗</a></div></section>
      <footer><Link className="brand" href="/">VANTORA<span className="brandMark">✦</span></Link><span>Where demand meets business.</span></footer>
    </main>
  );
}

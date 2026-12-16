export default function CampaignsPage() {
  return <main className="campaignsPage">
    <nav className="nav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="navLinks"><a href="/discover">Explore</a><a href="/pricing">Plans & pricing</a><a className="navCta" href="/dashboard#campaign-workspace">Workspace ↗</a></div></nav>
    <header className="campaignsHero">
      <span className="eyebrow">VANTORA CAMPAIGNS</span>
      <h1>Build and manage<br/><span>your acquisition campaigns.</span></h1>
      <p>Prepare a campaign brief for review, choose the offer and destination you want to promote, and set your preferred budget and duration. No payment is taken while billing is disabled.</p>
    </header>
    <section className="campaignsProcess" aria-label="How campaigns work">
      <div className="campaignStep"><span>01</span><div><h2>Publish an offer</h2><p>Select the product or service you want to promote. Keep its description, pricing, destination and fulfilment information accurate and up to date.</p></div><small>YOUR OFFER</small></div>
      <div className="campaignStep"><span>02</span><div><h2>Prepare your campaign</h2><p>Choose an objective—qualified enquiries, WhatsApp enquiries, website or store visits, or product awareness. Select a target market, add a destination where relevant, and set your preferred duration and total budget.</p></div><small>YOUR CAMPAIGN</small></div>
      <div className="campaignStep"><span>03</span><div><h2>Submit for review</h2><p>VANTORA reviews campaign details before activation. Submitting a brief does not activate a campaign, reserve distribution or trigger a charge.</p></div><small>REVIEW</small></div>
      <div className="campaignStep"><span>04</span><div><h2>Review campaign reporting</h2><p>When campaign delivery is enabled, reporting will distinguish sponsored views, clicks, qualified enquiries and confirmed outcomes. Clicks and enquiries are not counted as sales.</p></div><small>REPORTING</small></div>
    </section>
    <section className="campaignAvailability"><div><span className="eyebrow">CURRENT PILOT STATUS</span><h2>Campaign briefs can be submitted. Paid activation is not yet available.</h2><p>You can prepare and submit campaign briefs in your workspace. Campaign submissions are not subject to a monthly quantity cap. Billing is disabled, so campaigns cannot currently be paid for or activated. No money will be collected. The campaign workspace may display estimates or performance signals only where sufficient verified data exists; these are not promises of reach, enquiries or sales. Campaign delivery and reporting must be enabled and verified before paid campaigns can launch.</p><a className="primaryButton" href="/dashboard#campaign-workspace">Open campaign workspace ↗</a></div><aside><strong>Your campaign brief includes:</strong><ul><li>Selected published offer</li><li>Campaign objective and destination</li><li>Target market</li><li>Your chosen budget and duration</li><li>Review status and, when enabled, delivery reporting</li></ul></aside></section>
    <footer><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><span>Where demand meets business.</span></footer>
  </main>;
}

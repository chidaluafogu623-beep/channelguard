import Link from "next/link";
export default function CampaignsPage() {
  return <main className="campaignsPage">
    <nav className="nav"><Link className="brand" href="/">VANTORA<span className="brandMark">✦</span></Link><div className="navLinks"><a href="/discover">Explore</a><a href="/pricing">Plans & pricing</a><a className="navCta" href="/dashboard#campaign-workspace">Workspace ↗</a></div></nav>
    <header className="campaignsHero">
      <span className="eyebrow">VANTORA CAMPAIGNS</span>
      <h1>Put your offer<br/><span>in front of real demand.</span></h1>
      <p>Campaign access is the pay-as-you-go route for businesses that want VANTORA to distribute and measure a customer-acquisition campaign. You prepare the offer, set a budget and review the terms before any payment is made.</p>
    </header>
    <section className="campaignsProcess" aria-label="How campaigns work">
      <div className="campaignStep"><span>01</span><div><h2>Choose a published offer</h2><p>Select the product or service you want to promote. Your offer must be live and have accurate details, pricing and fulfilment information.</p></div><small>YOUR OFFER</small></div>
      <div className="campaignStep"><span>02</span><div><h2>Set the campaign brief</h2><p>Choose your objective, audience market, duration and maximum budget. The budget is a limit you set—not a charge already taken.</p></div><small>YOUR TARGET</small></div>
      <div className="campaignStep"><span>03</span><div><h2>Review the cost and pay</h2><p>Your campaign budget is the amount allocated to distribution. ₦3,500 is the minimum for NGN campaigns; you can choose a higher budget for a larger planned distribution. Before payment, VANTORA must show the channels, audience, delivery estimate, duration and refund terms.</p></div><small>YOUR APPROVAL</small></div>
      <div className="campaignStep"><span>04</span><div><h2>Track delivery and outcomes</h2><p>Follow campaign delivery, qualified enquiries, checkout visits and buyer-confirmed outcomes as separate measurements. Clicks are not counted as sales.</p></div><small>YOUR RESULTS</small></div>
    </section>
    <section className="campaignAvailability"><div><span className="eyebrow">CURRENT PILOT STATUS</span><h2>Campaign preparation is available. Paid delivery is not open yet.</h2><p>Campaign Access includes up to 2 campaign briefs per month; Plus is planned to include up to 20. You can save a campaign draft in your workspace. The first delivery channels are being prepared: VANTORA Discovery sponsored placements and introductions to buyers who have posted matching open requests. Buyers can now opt in to a limited public demand board; private request details remain protected. Campaigns still require platform approval, a verified payment and a working audience-delivery process before these channels can run. Payment collection is not enabled, so drafts cannot currently be launched. No money will be collected.</p><a className="primaryButton" href="/dashboard#campaign-workspace">Prepare a campaign draft ↗</a></div><aside><strong>Before launch, every seller will see:</strong><ul><li>Your chosen campaign budget (₦3,500 minimum for NGN)</li><li>Which VANTORA channels are available for your audience</li><li>How budget is allocated and what delivery can realistically be estimated</li><li>Audience and placement details</li><li>Start and end dates</li><li>Cancellation and refund terms</li><li>Campaign status and delivery reporting</li></ul></aside></section>
    <footer><Link className="brand" href="/">VANTORA<span className="brandMark">✦</span></Link><span>Where demand meets business.</span></footer>
  </main>;
}

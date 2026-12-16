import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (status:number, body:Record<string,unknown>) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req:Request) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers:cors});
  if (req.method !== "POST") return json(405,{error:"method_not_allowed"});

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json(401,{error:"authentication_required"});

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  const mode = Deno.env.get("PAYSTACK_MODE") || "disabled";
  const siteUrl = Deno.env.get("VANTORA_SITE_URL") || "https://channelguard-next.vercel.app";
  if (!url || !anon || !service) return json(503,{error:"billing_backend_not_configured"});
  const testModeAllowed = mode === "test" && Deno.env.get("VANTORA_ALLOW_TEST_CHECKOUT") === "true" && Boolean(secret?.startsWith("sk_test_"));
  const liveModeAllowed = mode === "live" && Deno.env.get("PAYSTACK_LIVE_ENABLED") === "true" && Boolean(secret?.startsWith("sk_live_"));
  if (!testModeAllowed && !liveModeAllowed) {
    return json(503,{error:"billing_not_configured",message:"Campaign checkout is unavailable. Test mode needs a Paystack test key; live mode requires an adult-managed merchant account and explicit live enablement."});
  }

  const userClient = createClient(url, anon, {global:{headers:{Authorization:authHeader}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:userResult,error:userError} = await userClient.auth.getUser();
  const user = userResult?.user;
  if (userError || !user || !user.email) return json(401,{error:"valid_account_email_required"});

  let body:Record<string,unknown>;
  try { body = await req.json(); } catch { return json(400,{error:"invalid_json"}); }
  const purpose = body.purpose;
  const admin = createClient(url, service, {auth:{persistSession:false,autoRefreshToken:false}});

  let amountMinor = 0;
  let paymentCurrency = "NGN";
  let billingPeriod:"monthly"|"annual"|null = null;
  let campaignId:string|null = null;
  let planCode:string|null = null;
  let metadata:Record<string,unknown> = {email:user.email};

  if (purpose === "campaign_budget") {
    campaignId = typeof body.campaign_id === "string" ? body.campaign_id : null;
    if (!campaignId || !/^[0-9a-f-]{36}$/i.test(campaignId)) return json(400,{error:"valid_campaign_id_required"});
    const {data:campaign,error} = await userClient.from("seller_campaigns")
      .select("id,seller_id,status,payment_status,approval_status,objective,budget_amount,currency,duration_days")
      .eq("id",campaignId).maybeSingle();
    if (error) return json(500,{error:"campaign_lookup_failed"});
    if (!campaign || campaign.seller_id !== user.id) return json(404,{error:"campaign_not_found"});
    if (campaign.status !== "draft" || campaign.payment_status !== "unpaid" || campaign.approval_status !== "approved") {
      return json(409,{error:"campaign_not_ready_for_payment",message:"A campaign must be approved and remain an unpaid draft before checkout."});
    }
    if (campaign.objective !== "qualified_leads") {
      return json(409,{error:"unsupported_campaign_objective",message:"The current campaign release supports qualified buyer enquiries only."});
    }
    paymentCurrency = String(campaign.currency || "NGN").trim().toUpperCase();
    if (!["NGN","USD"].includes(paymentCurrency) || !Number.isFinite(Number(campaign.budget_amount)) || Number(campaign.budget_amount) <= 0) {
      return json(400,{error:"unsupported_campaign_currency_or_budget",message:"Choose NGN or USD and enter a positive campaign budget."});
    }
    const {data:pricing,error:pricingError} = await admin.from("campaign_pricing_config")
      .select("enabled,qualified_lead_cost,currency").eq("id",true).maybeSingle();
    if (pricingError) return json(500,{error:"campaign_pricing_lookup_failed"});
    if (!pricing?.enabled || !Number(pricing.qualified_lead_cost) || Number(pricing.qualified_lead_cost) <= 0) {
      return json(503,{error:"campaign_delivery_pricing_not_configured",message:"Campaign checkout is unavailable until VANTORA publishes and enables its qualified-lead price."});
    }
    if (String(pricing.currency).toUpperCase() !== "USD") {
      return json(409,{error:"campaign_pricing_reference_must_be_usd"});
    }

    // Preserve the seller's selected payment currency, while snapshotting its USD budget
    // equivalent so delivery can debit the agreed USD $1.00 per qualified enquiry.
    let fxRateToUsd = 1;
    let fxQuotedAt = new Date().toISOString();
    if (paymentCurrency === "NGN") {
      const fxResponse = await fetch("https://open.er-api.com/v6/latest/USD");
      const fxData = await fxResponse.json().catch(() => null);
      const ngnPerUsd = Number(fxData?.rates?.NGN);
      const rateUpdatedAt = Number(fxData?.time_last_update_unix);
      const rateAgeSeconds = Date.now()/1000 - rateUpdatedAt;
      if (!fxResponse.ok || fxData?.result !== "success" || !Number.isFinite(ngnPerUsd) || ngnPerUsd <= 0 ||
          !Number.isFinite(rateUpdatedAt) || rateAgeSeconds < -3600 || rateAgeSeconds > 48*60*60) {
        return json(503,{error:"fx_quote_unavailable",message:"A current NGN/USD quote is temporarily unavailable. No payment was started."});
      }
      fxRateToUsd = 1 / ngnPerUsd;
      fxQuotedAt = new Date(rateUpdatedAt * 1000).toISOString();
    }
    const budgetUsd = Math.round(Number(campaign.budget_amount) * fxRateToUsd * 100) / 100;
    if (!Number.isFinite(budgetUsd) || budgetUsd <= 0) return json(400,{error:"invalid_usd_budget_equivalent"});
    if (budgetUsd < Number(pricing.qualified_lead_cost)) {
      return json(400,{error:"campaign_budget_below_one_qualified_enquiry",message:"Your campaign budget must be at least the current currency equivalent of one qualified enquiry ($1.00)."});
    }
    
    const {error:fxSaveError} = await admin.from("seller_campaigns").update({
      budget_amount_usd:budgetUsd,fx_rate_to_usd:fxRateToUsd,fx_quoted_at:fxQuotedAt
    }).eq("id",campaign.id).eq("seller_id",user.id).eq("status","draft").eq("payment_status","unpaid");
    if (fxSaveError) return json(500,{error:"could_not_save_campaign_fx_snapshot"});

    amountMinor = Math.round(Number(campaign.budget_amount) * 100);
    const providerMinimum = paymentCurrency === "USD" ? 200 : 5000;
    if (amountMinor < providerMinimum) {
      return json(400,{error:"provider_minimum_not_met",message:paymentCurrency === "USD" ? "Paystack's current USD transaction minimum is $2.00." : "Paystack's current NGN transaction minimum is ₦50.00."});
    }
    metadata = {...metadata,campaign_id:campaign.id,purpose:"campaign_budget",currency:paymentCurrency,budget_amount_usd:budgetUsd,fx_rate_to_usd:fxRateToUsd,fx_quoted_at:fxQuotedAt};
  } else if (purpose === "plus_subscription") {
    billingPeriod = body.billing_period === "annual" ? "annual" : body.billing_period === "monthly" ? "monthly" : null;
    if (!billingPeriod) return json(400,{error:"valid_billing_period_required"});
    const {data:profile,error} = await userClient.from("profiles").select("requested_plan,requested_billing_period").eq("id",user.id).maybeSingle();
    if (error) return json(500,{error:"profile_lookup_failed"});
    if (profile?.requested_plan !== "plus") return json(403,{error:"plus_plan_not_selected",message:"Choose VANTORA Plus from the pricing page before starting checkout."});
    if (profile?.requested_billing_period !== billingPeriod) return json(409,{error:"billing_period_mismatch",message:"Your saved billing period does not match this checkout. Select the plan again."});
    const now = new Date().toISOString();
    const {data:existingSubscription,error:subscriptionLookupError} = await admin.from("billing_subscriptions")
      .select("id,status,current_period_end").eq("user_id",user.id)
      .in("status",["active","non_renewing","past_due"])
      .gt("current_period_end",now).order("created_at",{ascending:false}).limit(1).maybeSingle();
    if(subscriptionLookupError)return json(500,{error:"existing_subscription_lookup_failed"});
    if(existingSubscription)return json(409,{error:"plus_already_active",message:"You already have a VANTORA Plus subscription with paid access remaining. Manage it from Billing & Transactions."});
    amountMinor = billingPeriod === "annual" ? 20000000 : 2000000;
    planCode = billingPeriod === "annual"
      ? Deno.env.get("PAYSTACK_PLUS_ANNUAL_PLAN_CODE") || null
      : Deno.env.get("PAYSTACK_PLUS_MONTHLY_PLAN_CODE") || null;
    if (!planCode) return json(503,{error:"paystack_plan_not_configured",message:"The approved Paystack live plan code has not been configured yet."});
    metadata = {...metadata,email:user.email.toLowerCase(),purpose:"plus_subscription",billing_period:billingPeriod,plan_code:planCode};
  } else {
    return json(400,{error:"unsupported_payment_purpose"});
  }

  const reference = `VANTORA-${crypto.randomUUID()}`;
  const {data:ledger,error:ledgerError} = await admin.from("billing_transactions").insert({
    user_id:user.id,purpose,campaign_id:campaignId,billing_period:billingPeriod,
    provider:"paystack",reference,amount_minor:amountMinor,currency:paymentCurrency,status:"initialized",metadata
  }).select("id").single();
  if (ledgerError || !ledger) return json(500,{error:"could_not_create_payment_record"});

  if (campaignId) {
    const {error:paymentError} = await admin.from("campaign_payments").insert({
      campaign_id:campaignId,seller_id:user.id,provider:"paystack",provider_payment_id:reference,
      transaction_reference:reference,amount:amountMinor/100,currency:paymentCurrency,status:"pending"
    });
    if (paymentError) {
      await admin.from("billing_transactions").update({status:"failed",updated_at:new Date().toISOString()}).eq("id",ledger.id);
      return json(500,{error:"could_not_create_campaign_payment_record"});
    }
  }

  const payload:Record<string,unknown> = {
    email:user.email,amount:amountMinor,currency:paymentCurrency,reference,
    callback_url:`${siteUrl.replace(/\/$/,"")}/billing?reference=${encodeURIComponent(reference)}`,
    metadata:{...metadata,vantora_transaction_id:ledger.id,user_id:user.id}
  };
  if (planCode) payload.plan = planCode;

  const response = await fetch("https://api.paystack.co/transaction/initialize",{
    method:"POST",
    headers:{Authorization:`Bearer ${secret}`,"Content-Type":"application/json"},
    body:JSON.stringify(payload)
  });
  const result = await response.json().catch(()=>null);
  if (!response.ok || !result?.status || !result?.data?.authorization_url) {
    await admin.from("billing_transactions").update({status:"failed",updated_at:new Date().toISOString()}).eq("id",ledger.id);
    if (campaignId) await admin.from("campaign_payments").update({status:"failed"}).eq("transaction_reference",reference);
    return json(502,{error:"paystack_initialization_failed",message:"Paystack did not create a checkout session."});
  }

  await admin.from("billing_transactions").update({
    status:"pending",authorization_url:result.data.authorization_url,updated_at:new Date().toISOString()
  }).eq("id",ledger.id);

  return json(200,{authorization_url:result.data.authorization_url,reference,purpose,amount_minor:amountMinor,currency:paymentCurrency,mode});
});

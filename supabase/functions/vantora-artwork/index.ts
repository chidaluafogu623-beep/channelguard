import * as resvg from "npm:@resvg/resvg-wasm@2.6.2";
const wasmReady = resvg.initWasm(fetch("https://unpkg.com/@resvg/resvg-wasm@2.6.2/index_bg.wasm"));
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-vantora-cron-token","Access-Control-Allow-Methods":"POST, OPTIONS"};
const esc = (v:string) => v.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]!));
const themes:Record<string,{headline:string;sub:string;accent:string;tag:string}> = {
 buyers:{headline:"Find what you need.",sub:"Discover products and services from businesses on VANTORA.",accent:"#7CE7FF",tag:"FOR BUYERS"},
 sellers:{headline:"Put your business in view.",sub:"Showcase what you offer and help the right customers find you.",accent:"#A8F0D0",tag:"FOR BUSINESSES"},
 growth:{headline:"Build with clarity.",sub:"Practical tools and smarter connections for your next business step.",accent:"#FFD58A",tag:"BUSINESS GROWTH"},
 marketplace:{headline:"A place for buyers and businesses.",sub:"Explore offers, share what you need, and make useful connections.",accent:"#D4B5FF",tag:"THE VANTORA NETWORK"}
};
Deno.serve(async (req:Request) => {
 if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
 if(req.method!=="POST") return Response.json({error:"Use POST."},{status:405,headers:cors});
 try {
  const token=(req.headers.get("Authorization")??"").replace(/^Bearer\s+/i,"");
  const cronToken=req.headers.get("x-vantora-cron-token")??"";
  const expectedCronToken=Deno.env.get("VANTORA_CRON_TOKEN")??"";
  if(!token && !(expectedCronToken && cronToken===expectedCronToken)) return Response.json({error:"Authentication required."},{status:401,headers:cors});
  const url=Deno.env.get("SUPABASE_URL");
  const raw=Deno.env.get("SUPABASE_SECRET_KEYS");
  if(!url||!raw) throw new Error("Supabase Edge Function environment is incomplete.");
  const secret=JSON.parse(raw).default;
  if(!secret) throw new Error("Default Supabase secret key unavailable.");
  const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  if(token){
   const {data:userData,error:userError}=await admin.auth.getUser(token);
   if(userError||!userData.user) return Response.json({error:"Valid sign-in required."},{status:401,headers:cors});
  }
  const body=await req.json();
  const theme=typeof body.theme==="string"?body.theme:"buyers";
  const preset=themes[theme];
  if(!preset) return Response.json({error:"Unknown artwork theme."},{status:400,headers:cors});
  const headline=typeof body.headline==="string"?body.headline.slice(0,72):preset.headline;
  const sub=typeof body.subheadline==="string"?body.subheadline.slice(0,140):preset.sub;
  const cta=typeof body.cta==="string"?body.cta.slice(0,32):"Explore VANTORA";
  const wrap=(s:string,n:number)=>{const out:string[]=[];let line="";for(const w of s.split(/\s+/)){const next=line?line+" "+w:w;if(next.length>n&&line){out.push(line);line=w;}else line=next;}if(line)out.push(line);return out.slice(0,4);};
  const h=wrap(headline,20), subLines=wrap(sub,34);
  const hSvg=h.map((v,i)=>'<text x="86" y="'+(470+i*82)+'" class="headline">'+esc(v)+'</text>').join("");
  const subY=540+h.length*65;
  const sSvg=subLines.map((v,i)=>'<text x="90" y="'+(subY+i*43)+'" class="sub">'+esc(v)+'</text>').join("");
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#071B55"/><stop offset=".52" stop-color="#123DA5"/><stop offset="1" stop-color="#07143F"/></linearGradient><linearGradient id="orb" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#6DE7FF"/><stop offset=".48" stop-color="#668BFF"/><stop offset="1" stop-color="#B58CFF"/></linearGradient><linearGradient id="card"><stop stop-color="#FFFFFF" stop-opacity=".28"/><stop offset="1" stop-color="#FFFFFF" stop-opacity=".06"/></linearGradient><filter id="shadow"><feGaussianBlur stdDeviation="22"/></filter><style>.brand{font:700 42px Arial,sans-serif;letter-spacing:5px;fill:#fff}.tag{font:700 19px Arial,sans-serif;letter-spacing:4px;fill:'+preset.accent+'}.headline{font:700 72px Arial,sans-serif;fill:#fff}.sub{font:400 31px Arial,sans-serif;fill:#DCE8FF}.cta{font:700 24px Arial,sans-serif;fill:#09215F}</style></defs><rect width="1080" height="1350" fill="url(#bg)"/><circle cx="890" cy="210" r="290" fill="#3C79FF" opacity=".22" filter="url(#shadow)"/><circle cx="890" cy="210" r="245" fill="none" stroke="#A9DFFF" stroke-opacity=".18" stroke-width="2"/><circle cx="890" cy="210" r="190" fill="url(#orb)" opacity=".2"/><path d="M0 850 C260 710 470 930 720 790 S1030 730 1080 790 V1350 H0Z" fill="#06133D" opacity=".48"/><path d="M0 1020 C300 880 580 1110 1080 900 V1350 H0Z" fill="#1B4FC0" opacity=".24"/><g transform="translate(650 210) rotate(-9)"><rect x="15" y="20" width="300" height="360" rx="34" fill="#020B2A" opacity=".35" filter="url(#shadow)"/><rect width="300" height="360" rx="34" fill="url(#card)" stroke="#FFFFFF" stroke-opacity=".45" stroke-width="2"/><rect x="28" y="30" width="244" height="170" rx="22" fill="url(#orb)" opacity=".92"/><circle cx="150" cy="112" r="62" fill="#E8F6FF" opacity=".9"/><path d="M115 112 L143 140 L194 83" fill="none" stroke="#2454B9" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/><rect x="34" y="230" width="180" height="13" rx="7" fill="#fff" opacity=".82"/><rect x="34" y="258" width="230" height="10" rx="5" fill="#fff" opacity=".38"/><rect x="34" y="282" width="150" height="10" rx="5" fill="#fff" opacity=".25"/><circle cx="246" cy="314" r="25" fill="'+preset.accent+'"/><path d="M235 314h22m-9-9 9 9-9 9" fill="none" stroke="#0B2B77" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(720 590) rotate(8)"><rect width="220" height="112" rx="24" fill="#FFFFFF" fill-opacity=".13" stroke="#FFFFFF" stroke-opacity=".4"/><circle cx="42" cy="56" r="18" fill="'+preset.accent+'"/><path d="M34 56l6 6 12-14" fill="none" stroke="#123A91" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="75" y="43" width="112" height="10" rx="5" fill="#fff" opacity=".8"/><rect x="75" y="63" width="82" height="8" rx="4" fill="#fff" opacity=".4"/></g><text x="86" y="112" class="brand">VANTORA</text><rect x="86" y="160" width="112" height="6" rx="3" fill="'+preset.accent+'"/><text x="90" y="390" class="tag">'+esc(preset.tag)+'</text>'+hSvg+sSvg+'<rect x="86" y="1120" width="390" height="76" rx="38" fill="'+preset.accent+'"/><text x="281" y="1168" text-anchor="middle" class="cta">'+esc(cta)+'</text><text x="86" y="1268" font="400 20px Arial,sans-serif" fill="#B8CCFF">Discover. Connect. Grow.</text><text x="86" y="1304" font="400 18px Arial,sans-serif" fill="#8FADEB">channelguard-next.vercel.app</text></svg>';
  await wasmReady;
  const png=new resvg.Resvg(svg).render().asPng();
  const path="social/"+theme+"/vantora-"+crypto.randomUUID()+".png";
  const {error:uploadError}=await admin.storage.from("vantora-media").upload(path,png,{contentType:"image/png",cacheControl:"31536000",upsert:false});
  if(uploadError) throw uploadError;
  const {data:publicData}=admin.storage.from("vantora-media").getPublicUrl(path);
  return Response.json({success:true,theme,format:"png",width:1080,height:1350,bucket:"vantora-media",path,publicUrl:publicData.publicUrl},{headers:{...cors,"Content-Type":"application/json"}});
 } catch(error) {
  return Response.json({error:error instanceof Error?error.message:"Artwork generation failed."},{status:500,headers:{...cors,"Content-Type":"application/json"}});
 }
});
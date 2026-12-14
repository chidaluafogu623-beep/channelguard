"use client";
import {useState} from "react";
export default function ShareOfferButton({url,title}:{url:string;title:string}){
 const [message,setMessage]=useState("");
 async function share(){
  try{
   if(typeof navigator!=="undefined"&&navigator.share){await navigator.share({title,url});setMessage("Share sheet opened.");}
   else if(typeof navigator!=="undefined"&&navigator.clipboard){await navigator.clipboard.writeText(url);setMessage("Offer link copied.");}
   else setMessage("Copy this page URL from your browser to share it.");
  }catch(error){if(error instanceof Error&&error.name!=="AbortError")setMessage("Could not share automatically. Copy the page URL instead.");}
 }
 return <div className="offerShareControl"><button className="secondaryButton" type="button" onClick={()=>void share()}>Share offer ↗</button>{message&&<small role="status">{message}</small>}</div>;
}
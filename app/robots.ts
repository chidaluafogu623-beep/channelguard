import type { MetadataRoute } from "next";
export default function robots():MetadataRoute.Robots{
 return {rules:{userAgent:"*",allow:"/"},sitemap:"https://channelguard-next.vercel.app/sitemap.xml"};
}
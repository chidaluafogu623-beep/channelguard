import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ["/", "/discover", "/demand", "/offer/"], disallow: ["/auth", "/dashboard", "/billing", "/admin", "/api/"] },
    ],
    sitemap: "https://channelguard-next.vercel.app/sitemap.xml",
  };
}

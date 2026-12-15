import type { MetadataRoute } from "next";

const base = "https://channelguard-next.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ["/", "/discover", "/demand", "/offer/"], disallow: ["/auth", "/dashboard", "/billing", "/admin", "/api/"] },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}

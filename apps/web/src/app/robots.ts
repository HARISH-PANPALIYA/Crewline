import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/discover", "/services", "/login", "/register"],
        disallow: ["/admin", "/customer", "/professional", "/auth"],
      },
    ],
  };
}

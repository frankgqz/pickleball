import type { MetadataRoute } from "next";

// The real public routes only: one page, no app/API internals.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://pickleball.gqz.app/",
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: "https://pickleball.gqz.app/faq",
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
  ];
}

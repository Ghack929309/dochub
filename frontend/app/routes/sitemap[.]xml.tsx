const SITE_URL = "https://docsavvy.app";

// Public pages only — authenticated platform routes are excluded from the sitemap
const staticRoutes = [
  { path: "/", changefreq: "weekly", priority: "1.0" },
  { path: "/auth/login", changefreq: "monthly", priority: "0.5" },
];

export async function loader() {
  const urls = staticRoutes
    .map(
      ({ path, changefreq, priority }) => `
  <url>
    <loc>${SITE_URL}${path}</loc>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`,
    )
    .join("");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
    },
  });
}

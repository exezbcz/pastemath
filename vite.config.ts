import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { createServer, defineConfig, type Plugin, type UserConfig } from "vite";

const shared: UserConfig = {
  // GitHub Pages serves the site under /pastemath/, and ondrejpulc.com/pastemath passes through to it.
  base: "/pastemath/",
  resolve: { alias: { "@": path.resolve("src") } },
  esbuild: { jsx: "automatic" },
};

const plain = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** The page is React, but visitors and search engines get it as finished HTML, with the questions also as data. */
const pageAsHtml: Plugin = {
  name: "page-as-html",
  transformIndexHtml: {
    order: "post",
    async handler(html, { server }) {
      if (!html.includes("<!--page-->")) return html; // the film
      const vite = server ?? (await createServer({ ...shared, configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } }));
      try {
        const page: string = (await vite.ssrLoadModule("/src/render.tsx")).render();
        const section = page.match(/<section id="questions"[\s\S]*$/)?.[0] ?? "";
        const mainEntity = [...section.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/g)].map(([, q, a]) => ({ "@type": "Question", name: plain(q!), acceptedAnswer: { "@type": "Answer", text: plain(a!) } }));
        const data = mainEntity.length ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity }).replace(/</g, "\\u003c")}</script>` : "";
        return html.replace("<!--page-->", () => page).replace("</head>", () => `${data}</head>`);
      } finally {
        if (!server) await vite.close();
      }
    },
  },
};

export default defineConfig({
  ...shared,
  plugins: [tailwindcss(), pageAsHtml],
  // Otherwise the browser keeps showing Ondra the page from an hour ago.
  server: { headers: { "Cache-Control": "no-store" } },
  preview: { headers: { "Cache-Control": "no-store" } },
  build: { rollupOptions: { onwarn: (warning, warn) => warning.code === "MODULE_LEVEL_DIRECTIVE" || warn(warning) } },
});

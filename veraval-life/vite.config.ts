import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const SITE_URL_TOKEN = "%VERAVAL_SITE_URL%";
const ROBOTS_TOKEN = "%VERAVAL_ROBOTS%";
const SITE_ORIGIN = "https://veravalcity.vercel.app";
const UNCACHED = new Set(["sw.js", "og.png", "robots.txt", "sitemap.xml"]);

function resolveSiteUrl(): string {
  const explicit = process.env.SITE_URL?.trim().replace(/\/$/, "") ?? "";
  if (!explicit) return SITE_ORIGIN;
  if (/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(explicit)) return explicit;
  console.warn(
    `SITE_URL must be an https origin with no path. Using ${SITE_ORIGIN}.`,
  );
  return SITE_ORIGIN;
}

function robotsDirective(): string {
  return process.env.VERCEL_ENV === "preview"
    ? "noindex, nofollow"
    : "index, follow, max-image-preview:large";
}

function citySeo(): Plugin {
  return {
    name: "veraval-city-seo",
    transformIndexHtml(html) {
      return html
        .replaceAll(SITE_URL_TOKEN, resolveSiteUrl())
        .replaceAll(ROBOTS_TOKEN, robotsDirective());
    },
    closeBundle() {
      const dist = resolve(process.cwd(), "dist");
      if (process.env.VERCEL_ENV === "preview") {
        writeFileSync(join(dist, "robots.txt"), "User-agent: *\nDisallow: /\n");
        return;
      }
      const origin = resolveSiteUrl();
      const lastmod = new Date().toISOString().slice(0, 10);
      writeFileSync(
        join(dist, "robots.txt"),
        `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`,
      );
      writeFileSync(
        join(dist, "sitemap.xml"),
        `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${origin}/</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`,
      );
    },
  };
}

function cityServiceWorker(): Plugin {
  return {
    name: "veraval-city-service-worker",
    apply: "build",
    closeBundle() {
      const dist = resolve(process.cwd(), "dist");
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name);
          if (statSync(full).isDirectory()) walk(full);
          else if (!UNCACHED.has(name))
            files.push(`/${relative(dist, full).split("\\").join("/")}`);
        }
      };
      walk(dist);
      const cache = `veraval-city-${Date.now().toString(36)}`;
      writeFileSync(
        join(dist, "sw.js"),
        `const CACHE=${JSON.stringify(cache)}
const ASSETS=${JSON.stringify(files)}
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')))
    return
  }
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone()
      caches.open(CACHE).then((cache) => cache.put(request, copy))
    }
    return response
  })))
})
`,
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), citySeo(), cityServiceWorker()],
});

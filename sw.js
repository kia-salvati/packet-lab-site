/* Packet Lab service worker: makes the published site readable offline.
 *
 * tools/publish-site.sh fills in the two placeholders below when it builds the public site:
 *   CACHE_VERSION   a short hash of every published file. Any change to any page or asset gives a new
 *                   version, which changes these bytes, so the browser installs this worker again.
 *   PRECACHE_URLS   every page and asset, relative to this file (= the site root).
 *
 * Strategy (same-origin GET only; other origins are never touched or cached):
 *   pages (HTML)    stale-while-revalidate: answer from the cache at once, refresh the copy in the background
 *   everything else cache-first: the cache, else the network (and keep what came back)
 *   offline + not cached  → redirect to the cached course index
 */
const CACHE_VERSION = "3aa55d9f170a";
const PRECACHE_URLS = [
  "./",
  "assets/course.js",
  "assets/lab.js",
  "assets/style.css",
  "icons/apple-touch-icon.png",
  "icons/favicon-32.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/icon-maskable.svg",
  "icons/icon.svg",
  "index.html",
  "lessons/01-packets-and-layers.html",
  "lessons/02-journey-to-youtube.html",
  "lessons/03-censor-toolbox.html",
  "lessons/04-evasion-ideas.html",
  "lessons/05-hands-on.html",
  "lessons/06-fingerprints.html",
  "lessons/07-crafting-packets.html",
  "lessons/08-tiny-tunnel.html",
  "lessons/09-quic-and-udp.html",
  "lessons/10-capstone.html",
  "lessons/L00-lab-bench.html",
  "lessons/L01-binary-hex.html",
  "lessons/L02-what-is-a-network.html",
  "lessons/L04-wireshark-basics.html",
  "lessons/L05-cables-fiber-signals.html",
  "lessons/L06-ethernet-mac.html",
  "lessons/L07-arp.html",
  "lessons/L08-switches.html",
  "lessons/L09-vlans.html",
  "lessons/L10-ipv4.html",
  "lessons/L11-subnetting.html",
  "lessons/L12-dhcp.html",
  "lessons/L13-ipv6.html",
  "lessons/L14-nat.html",
  "lessons/L15-routing.html",
  "lessons/L16-icmp-mtu.html",
  "lessons/L17-dynamic-routing.html",
  "lessons/L18-bgp.html",
  "lessons/L19-redundancy-ha.html",
  "lessons/L20-tcp-udp.html",
  "lessons/L21-ports-protocols.html",
  "lessons/L22-dns.html",
  "lessons/L23-tls-certificates.html",
  "lessons/L25-proxies-load-balancers.html",
  "lessons/L26-wifi.html",
  "lessons/L27-wifi-security.html",
  "lessons/L28-wan.html",
  "lessons/L29-datacenter-sdn.html",
  "lessons/L30-virtualization-cloud.html",
  "lessons/L31-security-aaa.html",
  "lessons/L32-attacks.html",
  "lessons/L33-firewalls.html",
  "lessons/L34-remote-access-vpn.html",
  "lessons/L35-policies.html",
  "lessons/L36-monitoring.html",
  "lessons/L37-qos-shaping.html",
  "lessons/L38-linux-toolkit.html",
  "lessons/L39-physical-faults.html",
  "lessons/L40-troubleshooting-lab.html",
  "lessons/L42-build-a-censor.html",
  "lessons/L45-measuring-censorship.html",
  "lessons/L49-doh-dot-ech.html",
  "lessons/L50-cdns-fronting.html",
  "lessons/L52-vpn-protocols.html",
  "lessons/L53-proxy-protocols.html",
  "lessons/L55-research-method.html",
  "lessons/L56-exam.html",
  "manifest.webmanifest"
];
const CACHE_PREFIX = "packet-lab-";
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const ROOT = new URL("./", self.location).href;
const OFFLINE_FALLBACK = new URL("index.html", ROOT).href;

/* Install: download everything into a fresh cache. "reload" skips the HTTP cache, so a new version
 * never stores a stale file. If any download fails, install fails and the old worker stays. */
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE_URLS.map((url) => new Request(new URL(url, ROOT), { cache: "reload" })));
  })());
});

/* Activate: delete caches from older versions, then take control of open pages. */
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

/* The page's "Update ready — reload" button asks a waiting worker to take over. */
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(ROOT)) return;   // let the browser handle it
  const isPage = request.mode === "navigate" || (request.headers.get("accept") || "").includes("text/html");
  event.respondWith(isPage ? staleWhileRevalidate(event) : cacheFirst(request));
});

async function staleWhileRevalidate(event) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(event.request, { ignoreSearch: true });
  const refresh = fetchAndStore(cache, event.request);
  if (cached) {
    event.waitUntil(refresh.catch(() => {}));   // update in the background; offline is fine
    return cached;
  }
  try {
    return await refresh;
  } catch (offline) {
    // Redirect (not just answer) so the index's relative links resolve from the site root, not lessons/.
    if (event.request.mode === "navigate" && (await cache.match(OFFLINE_FALLBACK))) {
      return Response.redirect(OFFLINE_FALLBACK, 302);
    }
    return (await cache.match(OFFLINE_FALLBACK)) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: true });
  return cached || fetchAndStore(cache, request);
}

/* Fetch from the network and keep a copy of good same-origin answers. */
async function fetchAndStore(cache, request) {
  const response = await fetch(request);
  if (response.ok && response.type === "basic") await cache.put(request, response.clone());
  return response;
}

// Service worker for /bible/ (scope /bible/ — more specific than the site-wide
// /sw.js, so it owns these pages). BUILD is substituted by build_static.py;
// a new build gets new cache names and the old ones are dropped.
const BUILD = '__BUILD__';
const SHELL = 'bible-shell-' + BUILD;
const DATA = 'bible-data-' + BUILD;
const SHELL_URLS = [
    '/bible/', '/bible/en/',
    '/bible/static/style.css?v=' + BUILD, '/bible/static/app.js?v=' + BUILD,
    '/bible/static/refparse.js?v=' + BUILD, '/bible/static/icon.svg',
    '/bible/data/books.json?v=' + BUILD,
];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(SHELL);
        await Promise.all(SHELL_URLS.map((u) => cache.add(u).catch(() => {})));
        self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keep = new Set([SHELL, DATA]);
        for (const k of await caches.keys()) if (k.startsWith('bible-') && !keep.has(k)) await caches.delete(k);
        await self.clients.claim();
    })());
});

async function cacheFirst(request, name) {
    const cache = await caches.open(name);
    const hit = await cache.match(request, { ignoreSearch: false });
    if (hit) return hit;
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
}

// Pages: network first (fresh build), cached copy when offline; any cached
// shell can render any chapter because the app renders from data/*.json.
async function page(request) {
    const cache = await caches.open(SHELL);
    try {
        const res = await fetch(request);
        if (res.ok) cache.put(request, res.clone());
        return res;
    } catch (e) {
        const hit = await cache.match(request, { ignoreSearch: true });
        if (hit) return hit;
        const en = new URL(request.url).pathname.startsWith('/bible/en/');
        const shell = await cache.match(en ? '/bible/en/' : '/bible/');
        if (shell) return shell;
        throw e;
    }
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin || !url.pathname.startsWith('/bible/')) return;
    if (request.mode === 'navigate') { event.respondWith(page(request)); return; }
    if (url.pathname.startsWith('/bible/data/')) { event.respondWith(cacheFirst(request, DATA)); return; }
    if (url.pathname.startsWith('/bible/static/')) { event.respondWith(cacheFirst(request, SHELL)); }
});

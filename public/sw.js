self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open("continuum-v5")
      .then((c) => c.addAll(["/logo.svg", "/icon192.png"])),
  ),
);
self.addEventListener("fetch", (event) => {
  const u = new URL(event.request.url);
  if (
    u.origin === location.origin &&
    ["/logo.svg", "/icon192.png"].includes(u.pathname)
  )
    event.respondWith(
      caches
        .open("continuum-v5")
        .then((cache) => cache.match(event.request))
        .then((r) => r || fetch(event.request)),
    );
});

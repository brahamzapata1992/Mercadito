self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch (x) {}
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || "Mercadito", {
      body: d.body || "",
      icon: "/apple-touch-icon.png",
      data: { url: "/" },
    });
    try { if (d.badge != null && self.navigator.setAppBadge) await self.navigator.setAppBadge(d.badge); } catch (x) {}
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow("/");
  }));
});

// Shows notifications sent by the server (lib/push.ts), even with no Sahay+ tab open.

self.addEventListener("push", (event) => {
  const n = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(n.title || "Sahay+", {
      body: n.body || "",
      // The same notification from an open tab has the same tag, so it replaces this one.
      tag: n.id,
      requireInteraction: ["safety_alert", "medication_reminder"].includes(n.type),
      data: { url: n.type === "message" ? "/caregiver/messages" : "/dashboard" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/dashboard", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (tabs) => {
      const tab = tabs[0];
      if (!tab) return self.clients.openWindow(url);
      await tab.focus();
      // navigate() is refused for a tab this worker doesn't control yet
      return tab.navigate(url).catch(() => self.clients.openWindow(url));
    }),
  );
});

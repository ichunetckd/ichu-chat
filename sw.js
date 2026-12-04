const CACHE_NAME = "ichu-chat-shell-v1";

self.addEventListener("install", event => {
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch (_) { data = { body: event.data ? event.data.text() : "" }; }

  const message = data.data || data;
  const title = message.title || "ICHU CHAT";
  const options = {
    body: message.body || "നിങ്ങൾക്ക് പുതിയ അറിയിപ്പുണ്ട്.",
    icon: "./icon.svg",
    badge: "./icon.svg",
    tag: message.tag || "ichu-chat-notification",
    renotify: true,
    data: { url: message.url || "./" }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "./", self.location.href).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        if ("navigate" in client && client.url !== target) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});


/* Firebase Messaging background support.
   Data-only push notifications are displayed by the push handler above. */
importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyA8zIVgGPrM8KQnpkAhaM-V9i7rjOsi0mw",
  authDomain: "ichu-chat.firebaseapp.com",
  databaseURL: "https://ichu-chat-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "ichu-chat",
  storageBucket: "ichu-chat.firebasestorage.app",
  messagingSenderId: "1011612051726",
  appId: "1:1011612051726:web:45eae0b78871ab092e0f5f",
  measurementId: "G-3HHMK5C8S4"
});
const ichuMessaging = firebase.messaging();
ichuMessaging.onBackgroundMessage(payload => {
  // The generic push listener above displays the data-only notification once.
  console.info("ICHU background push received", payload?.data || {});
});

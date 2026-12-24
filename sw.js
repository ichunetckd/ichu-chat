const CACHE_NAME = "ichu-chat-shell-v12";
const SHELL_FILES = [
  "./", "./index.html", "./app.js", "./style.css",
  "./manifest.webmanifest", "./icon.svg", "./samastha-banner.webp"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(SHELL_FILES.map(path =>
      cache.add(path).catch(error => console.warn("ICHU shell cache skipped:", path, error))
    ));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("ichu-chat-shell-") && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

/* Keep the app shell and required third-party SDK scripts available offline. */
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (request.mode === "navigate") {
      event.respondWith((async () => {
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put("./index.html", response.clone()).catch(() => {});
          }
          return response;
        } catch (_) {
          return (await caches.match("./index.html")) || Response.error();
        }
      })());
      return;
    }
    if (request.destination === "script" || request.destination === "style") {
      // Always check the network for executable assets so query-string cache
      // busting and normal deployments cannot leave clients on stale app code.
      event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const response = await fetch(request, { cache: "no-cache" });
          if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
          return response;
        } catch (_) {
          return (await caches.match(request, { ignoreSearch: true })) || Response.error();
        }
      })());
      return;
    }
    if (request.destination === "image" || url.pathname.endsWith(".webmanifest")) {
      event.respondWith((async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      })());
      return;
    }
  } else if (request.destination === "script" &&
      (url.hostname === "cdn.jsdelivr.net" || url.hostname === "www.gstatic.com")) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response && response.ok && response.type !== "opaque") {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    })());
  }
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
    data: {
      url: message.url || "./",
      payload: {
        type: message.type || "",
        chat_id: message.chat_id || "",
        message_id: message.message_id || "",
        status_id: message.status_id || "",
        call_id: message.call_id || "",
        signal_type: message.signal_type || "",
        sender_id: message.sender_id || ""
      }
    }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "./", self.location.href).href;
  const payload = event.notification.data?.payload || {};
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    let client = windows.find(item => new URL(item.url).origin === self.location.origin);
    if (client) {
      await client.focus();
    } else if (self.clients.openWindow) {
      client = await self.clients.openWindow(target);
    }
    if (client && Object.keys(payload).length) {
      const deliver = () => { try { client.postMessage({ type: "ICHU_NOTIFICATION_CLICK", payload }); } catch (_) {} };
      deliver();
      setTimeout(deliver, 700);
      setTimeout(deliver, 1800);
    }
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


/* Android Web Share Target: receive shares from other apps. */
self.addEventListener("fetch", event => {
  const request = event.request;
  const target = new URL(request.url);
  if (request.method !== "POST" || target.origin !== self.location.origin ||
      !target.pathname.endsWith("/") && !target.pathname.endsWith("/index.html")) return;
  if (!target.searchParams.has("share-target")) return;
  event.respondWith((async () => {
    let payload = { type:"ICHU_INCOMING_SHARE", title:"", text:"", url:"", files:[] };
    try {
      const form = await request.formData();
      payload.title = String(form.get("title") || "");
      payload.text = String(form.get("text") || "");
      payload.url = String(form.get("url") || "");
      payload.files = form.getAll("files").filter(file => file && typeof file.arrayBuffer === "function" && file.size > 0);
    } catch (error) {
      console.warn("ICHU share target form read failed", error);
    }
    const clientsList = await self.clients.matchAll({ type:"window", includeUncontrolled:true });
    let client = clientsList.find(item => new URL(item.url).origin === self.location.origin);
    if (client) {
      await client.focus();
    } else if (self.clients.openWindow) {
      client = await self.clients.openWindow("./");
    }
    if (client) {
      // Send more than once so a freshly opened page has time to attach its listener.
      const deliver = () => { try { client.postMessage(payload); } catch (_) {} };
      deliver();
      setTimeout(deliver, 700);
      setTimeout(deliver, 1800);
    }
    return Response.redirect(new URL("./", self.location.href).href, 303);
  })());
});

/* Service worker de KollectA: permite instalar la app y abrirla aunque la red falle.
   - Nunca guarda respuestas de /api, /socket.io ni /uploads (datos siempre frescos).
   - Páginas: primero la red; sin conexión, la última versión guardada de la app.
   - Archivos de /assets (con hash en el nombre) e íconos: se guardan la primera vez. */

const CACHE = "kollecta-v2";
const APP = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/favicon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((nombres) => Promise.all(nombres.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/(api|socket\.io|uploads)\//.test(url.pathname)) return;

  // Navegación (abrir una pantalla): red primero, y si no hay conexión la app guardada.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((respuesta) => {
          const copia = respuesta.clone();
          caches.open(CACHE).then((cache) => cache.put("/", copia));
          return respuesta;
        })
        .catch(() => caches.match("/"))
    );
    return;
  }

  // Archivos estáticos: de la caché si ya están; si no, de la red y se guardan.
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then(
        (guardada) =>
          guardada ||
          fetch(request).then((respuesta) => {
            if (respuesta.ok) {
              const copia = respuesta.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copia));
            }
            return respuesta;
          })
      )
    );
  }
});

/* ------------------------- Notificaciones push -------------------------
   El servidor manda { titulo, cuerpo, enlace, etiqueta }.
   Si KollectA está abierta y a la vista, no se muestra nada (la app ya lo
   avisa con su campanita y el contador de mensajes). */
self.addEventListener("push", (event) => {
  let datos = {};
  try {
    datos = event.data ? event.data.json() : {};
  } catch {
    datos = { cuerpo: event.data ? event.data.text() : "" };
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      const aLaVista = ventanas.some((v) => v.visibilityState === "visible" && v.focused);
      if (aLaVista && datos.etiqueta !== "prueba") return undefined;
      return self.registration.showNotification(datos.titulo || "KollectA", {
        body: datos.cuerpo || "",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag: datos.etiqueta || undefined,
        renotify: Boolean(datos.etiqueta),
        data: { enlace: datos.enlace || "/" },
      });
    })
  );
});

// Tocar la notificación: abre (o enfoca) KollectA en la pantalla del aviso.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = new URL(event.notification.data?.enlace || "/", self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((v) => new URL(v.url).origin === self.location.origin);
      if (abierta) {
        return abierta.focus().then((v) => (v && "navigate" in v ? v.navigate(destino) : undefined)).catch(() => self.clients.openWindow(destino));
      }
      return self.clients.openWindow(destino);
    })
  );
});


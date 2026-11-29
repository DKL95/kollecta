/* ==========================================================================
   Notificaciones push en este dispositivo (Web Push).
   Las categorías deben coincidir con models/push.js (lo revisa tests/frontend.test.mjs).
   ========================================================================== */

import { apiRequest, TOKEN_KEY } from "../api/client.js";

export const CATEGORIAS_PUSH = [
  { id: "mensajes", nombre: "Mensajes", detalle: "Chats y grupos" },
  { id: "interacciones", nombre: "Likes, comentarios y menciones", detalle: "En tus publicaciones y Klips" },
  { id: "social", nombre: "Amistades", detalle: "Solicitudes de amistad y seguidores" },
  { id: "ordenes", nombre: "Órdenes", detalle: "Compras, ventas e intercambios" },
  { id: "avisos", nombre: "Avisos de KollectA", detalle: "Moderación y mensajes del sistema" },
];

export function esIphone(userAgent = navigator.userAgent, plataforma = navigator.platform, toques = navigator.maxTouchPoints) {
  return /iPad|iPhone|iPod/.test(userAgent) || (plataforma === "MacIntel" && toques > 1);
}

function estaInstalada() {
  return Boolean(window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone);
}

/**
 * "si"               → se puede activar aquí.
 * "iphone-instalar"  → iPhone/iPad: primero hay que agregar KollectA a la pantalla de inicio.
 * "no"               → este navegador no tiene push (p. ej. la app de Android hecha con Capacitor).
 */
export function soportePush() {
  if (typeof window === "undefined") return "no";
  if (esIphone() && !estaInstalada()) return "iphone-instalar";
  const tiene = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  return tiene ? "si" : "no";
}

export function permisoPush() {
  return typeof Notification === "undefined" ? "default" : Notification.permission;
}

// La clave VAPID viene en base64 "url"; el navegador la quiere como bytes.
export function base64UrlABytes(base64) {
  const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
  const normal = (base64 + relleno).replace(/-/g, "+").replace(/_/g, "/");
  const binario = atob(normal);
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

function mismosBytes(a, b) {
  if (!a || !b) return false;
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

function nombreDispositivo() {
  const ua = navigator.userAgent;
  if (esIphone()) return /iPad/.test(ua) || (navigator.maxTouchPoints > 1 && !/iPhone/.test(ua)) ? "iPad" : "iPhone";
  if (/Android/.test(ua)) return "Android";
  if (/Windows/.test(ua)) return "Windows";
  if (/Mac/.test(ua)) return "Mac";
  return "Navegador";
}

async function registroSw() {
  const existente = await navigator.serviceWorker.getRegistration();
  if (!existente) await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

export async function suscripcionActual() {
  if (soportePush() !== "si") return null;
  const registro = await navigator.serviceWorker.getRegistration();
  return registro ? registro.pushManager.getSubscription() : null;
}

// Pide permiso (si hace falta), suscribe este navegador y lo registra en el servidor.
export async function activarPush(clavePublica) {
  if (soportePush() !== "si") throw new Error("Este dispositivo no puede recibir notificaciones push");
  if (!clavePublica) throw new Error("Las notificaciones todavía no están activadas en el servidor");

  const permiso = await Notification.requestPermission();
  if (permiso === "denied") {
    throw new Error("Bloqueaste las notificaciones de KollectA. Actívalas en los ajustes del navegador o del teléfono.");
  }
  if (permiso !== "granted") throw new Error("No diste permiso para las notificaciones");

  const registro = await registroSw();
  const clave = base64UrlABytes(clavePublica);
  let suscripcion = await registro.pushManager.getSubscription();
  // Si el servidor cambió de claves, la suscripción vieja ya no sirve.
  if (suscripcion && !mismosBytes(suscripcion.options?.applicationServerKey, clave)) {
    await suscripcion.unsubscribe();
    suscripcion = null;
  }
  if (!suscripcion) {
    suscripcion = await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
  }

  await apiRequest("/push/suscripciones", {
    method: "POST",
    body: { suscripcion: suscripcion.toJSON(), dispositivo: nombreDispositivo() },
  });
  return suscripcion;
}

export async function desactivarPush() {
  const suscripcion = await suscripcionActual();
  if (!suscripcion) return;
  await apiRequest("/push/suscripciones", { method: "DELETE", body: { endpoint: suscripcion.endpoint } }).catch(() => {});
  await suscripcion.unsubscribe().catch(() => {});
}

// Al abrir la app: si este dispositivo ya tenía push, se vuelve a registrar en la
// cuenta con la que se entró (por si el navegador renovó la suscripción o se cambió de cuenta).
export async function resincronizarPush() {
  try {
    if (soportePush() !== "si" || permisoPush() !== "granted") return;
    const suscripcion = await suscripcionActual();
    if (!suscripcion) return;
    await apiRequest("/push/suscripciones", {
      method: "POST",
      body: { suscripcion: suscripcion.toJSON(), dispositivo: nombreDispositivo() },
    });
  } catch {
    // Sin conexión o push apagado en el servidor: se intenta la próxima vez.
  }
}

// Al cerrar sesión: el servidor deja de mandar avisos de esta cuenta a este dispositivo.
// El token se toma ANTES de que se borre la sesión (la búsqueda de la suscripción es asíncrona).
export function olvidarDispositivo() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token || soportePush() !== "si") return;
  suscripcionActual()
    .then((suscripcion) => {
      if (!suscripcion) return undefined;
      return fetch("/api/push/suscripciones", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: suscripcion.endpoint }),
      });
    })
    .catch(() => {});
}

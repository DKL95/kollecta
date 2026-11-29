/* ==========================================================================
   Notificaciones push (Web Push con claves VAPID).
   - Llegan al teléfono o a la compu aunque KollectA esté cerrada:
     Android (Chrome), iPhone con la app agregada a la pantalla de inicio
     (iOS 16.4 o más nuevo) y navegadores de escritorio.
   - Claves en el .env: VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY
     (se generan con: npx web-push generate-vapid-keys). Sin ellas, el push
     queda apagado y todo lo demás funciona igual.
   - Las suscripciones que el navegador ya dio de baja (404/410) se borran solas.
   - Nunca detiene la petición que la originó: los errores solo se registran.
   ========================================================================== */

const webpush = require("web-push");

const Usuario = require("../models/Usuario");
const { CATEGORIA_POR_TIPO, PREFERENCIAS_PUSH_POR_OMISION } = require("../models/push");
const logger = require("../config/logger");

let configurado = null; // null = sin revisar, true/false = ya se revisó

function activo() {
    if (configurado !== null) return configurado;
    const publica = process.env.VAPID_PUBLIC_KEY;
    const privada = process.env.VAPID_PRIVATE_KEY;
    if (!publica || !privada) {
        configurado = false;
        return false;
    }
    try {
        webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://kollecta.onrender.com", publica, privada);
        configurado = true;
    } catch (error) {
        logger.error("Claves VAPID inválidas; el push queda apagado:", error.message);
        configurado = false;
    }
    return configurado;
}

function clavePublica() {
    return activo() ? process.env.VAPID_PUBLIC_KEY : null;
}

// Las pruebas cambian el envío real por uno falso.
let enviador = (suscripcion, cuerpo, opciones) => webpush.sendNotification(suscripcion, cuerpo, opciones);
function usarEnviador(fn) {
    enviador = fn || ((suscripcion, cuerpo, opciones) => webpush.sendNotification(suscripcion, cuerpo, opciones));
    configurado = null;
}

function recortar(texto, max) {
    const limpio = String(texto || "").replace(/\s+/g, " ").trim();
    return limpio.length > max ? `${limpio.slice(0, max - 1)}…` : limpio;
}

/**
 * Envía un push a todos los dispositivos de una persona.
 * aviso = { titulo, cuerpo, enlace, etiqueta, categoria }
 * Regresa cuántos dispositivos lo recibieron (0 si está apagado o no quiere esa categoría).
 */
async function enviarPush(usuarioId, aviso) {
    if (!usuarioId || !activo()) return 0;
    try {
        const usuario = await Usuario.findById(usuarioId).select("+suscripcionesPush preferenciasPush activo").lean();
        if (!usuario || usuario.activo === false || !usuario.suscripcionesPush?.length) return 0;

        const preferencias = { ...PREFERENCIAS_PUSH_POR_OMISION, ...(usuario.preferenciasPush || {}) };
        if (aviso.categoria && preferencias[aviso.categoria] === false) return 0;

        const cuerpo = JSON.stringify({
            titulo: recortar(aviso.titulo || "KollectA", 80),
            cuerpo: recortar(aviso.cuerpo, 180),
            enlace: aviso.enlace || "/",
            etiqueta: aviso.etiqueta || ""
        });

        const vencidas = [];
        let enviados = 0;
        await Promise.all(
            usuario.suscripcionesPush.map(async (s) => {
                try {
                    await enviador({ endpoint: s.endpoint, keys: s.keys }, cuerpo, { TTL: 60 * 60 * 24, urgency: "normal" });
                    enviados++;
                } catch (error) {
                    if (error?.statusCode === 404 || error?.statusCode === 410) vencidas.push(s.endpoint);
                    else logger.warn(`Push no entregado (${error?.statusCode || "sin código"}): ${error?.message || error}`);
                }
            })
        );

        if (vencidas.length) {
            await Usuario.updateOne({ _id: usuarioId }, { $pull: { suscripcionesPush: { endpoint: { $in: vencidas } } } });
        }
        return enviados;
    } catch (error) {
        logger.error("Error al enviar push:", error);
        return 0;
    }
}

// Push de una notificación de la campana (like, comentario, orden...).
function pushDeNotificacion(notificacion) {
    return enviarPush(notificacion.destinatario, {
        titulo: "KollectA",
        cuerpo: notificacion.mensaje,
        enlace: notificacion.enlace || "/notificaciones",
        etiqueta: `notificacion-${notificacion._id}`,
        categoria: CATEGORIA_POR_TIPO[notificacion.tipo] || "avisos"
    });
}

module.exports = { activo, clavePublica, enviarPush, pushDeNotificacion, usarEnviador, recortar };

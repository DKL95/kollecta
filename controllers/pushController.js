/* ==========================================================================
   Notificaciones push (/api/push).
   - GET    /                 → ¿está activo el push?, clave pública, mis preferencias
                                y cuántos dispositivos tengo registrados.
   - POST   /suscripciones    → registrar este dispositivo.
   - DELETE /suscripciones    → dar de baja este dispositivo.
   - PUT    /preferencias     → qué tipos de aviso quiero (mensajes, likes...).
   - POST   /prueba           → mandarme un push de prueba.
   ========================================================================== */

const Usuario = require("../models/Usuario");
const { CATEGORIAS_PUSH, MAX_DISPOSITIVOS_PUSH, PREFERENCIAS_PUSH_POR_OMISION } = require("../models/push");
const push = require("../services/push");
const logger = require("../config/logger");

function preferenciasDe(usuario) {
    const guardadas = usuario?.preferenciasPush?.toObject ? usuario.preferenciasPush.toObject() : usuario?.preferenciasPush || {};
    return { ...PREFERENCIAS_PUSH_POR_OMISION, ...guardadas };
}

// Revisa que la suscripción tenga la forma que da el navegador (PushSubscription.toJSON()).
function leerSuscripcion(cuerpo) {
    const s = cuerpo?.suscripcion;
    const endpoint = typeof s?.endpoint === "string" ? s.endpoint.trim() : "";
    const p256dh = s?.keys?.p256dh;
    const auth = s?.keys?.auth;
    let url;
    try {
        url = new URL(endpoint);
    } catch {
        return null;
    }
    if (url.protocol !== "https:" || endpoint.length > 1000) return null;
    if (typeof p256dh !== "string" || typeof auth !== "string" || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) return null;
    return { endpoint, keys: { p256dh, auth } };
}

// GET /api/push
async function estadoPush(req, res) {
    try {
        const usuario = await Usuario.findById(req.usuario.id).select("+suscripcionesPush preferenciasPush");
        if (!usuario) return res.status(404).json({ mensaje: "Usuario no encontrado" });
        res.json({
            activo: push.activo(),
            clavePublica: push.clavePublica(),
            preferencias: preferenciasDe(usuario),
            dispositivos: usuario.suscripcionesPush.length
        });
    } catch (error) {
        logger.error("Error al leer el estado del push:", error);
        res.status(500).json({ mensaje: "No se pudo leer la configuración de notificaciones" });
    }
}

// POST /api/push/suscripciones  { suscripcion: { endpoint, keys: { p256dh, auth } }, dispositivo? }
async function suscribir(req, res) {
    try {
        if (!push.activo()) {
            return res.status(503).json({ mensaje: "Las notificaciones push todavía no están activadas en el servidor" });
        }
        const suscripcion = leerSuscripcion(req.body);
        if (!suscripcion) return res.status(400).json({ mensaje: "La suscripción no es válida" });

        const dispositivo = String(req.body?.dispositivo || req.get("user-agent") || "").slice(0, 120);

        // El mismo endpoint no puede quedar en dos cuentas (p. ej. si alguien cambia de cuenta en el mismo teléfono).
        await Usuario.updateMany(
            { _id: { $ne: req.usuario.id }, "suscripcionesPush.endpoint": suscripcion.endpoint },
            { $pull: { suscripcionesPush: { endpoint: suscripcion.endpoint } } }
        );

        const usuario = await Usuario.findById(req.usuario.id).select("+suscripcionesPush");
        if (!usuario) return res.status(404).json({ mensaje: "Usuario no encontrado" });

        const resto = usuario.suscripcionesPush.filter((s) => s.endpoint !== suscripcion.endpoint);
        resto.push({ ...suscripcion, dispositivo, creadaEn: new Date() });
        // Si ya son muchos dispositivos se olvida el más viejo.
        usuario.suscripcionesPush = resto.slice(-MAX_DISPOSITIVOS_PUSH);
        await usuario.save();

        res.status(201).json({ mensaje: "Notificaciones activadas en este dispositivo", dispositivos: usuario.suscripcionesPush.length });
    } catch (error) {
        logger.error("Error al registrar el dispositivo para push:", error);
        res.status(500).json({ mensaje: "No se pudieron activar las notificaciones" });
    }
}

// DELETE /api/push/suscripciones  { endpoint }
async function desuscribir(req, res) {
    try {
        const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint.trim() : "";
        if (!endpoint) return res.status(400).json({ mensaje: "Falta el dispositivo a dar de baja" });
        await Usuario.updateOne({ _id: req.usuario.id }, { $pull: { suscripcionesPush: { endpoint } } });
        res.json({ mensaje: "Notificaciones desactivadas en este dispositivo" });
    } catch (error) {
        logger.error("Error al dar de baja el push:", error);
        res.status(500).json({ mensaje: "No se pudieron desactivar las notificaciones" });
    }
}

// PUT /api/push/preferencias  { mensajes?, interacciones?, social?, ordenes?, avisos? }
async function actualizarPreferencias(req, res) {
    try {
        const cuerpo = req.body || {};
        const usuario = await Usuario.findById(req.usuario.id).select("preferenciasPush");
        if (!usuario) return res.status(404).json({ mensaje: "Usuario no encontrado" });

        const preferencias = preferenciasDe(usuario);
        for (const categoria of CATEGORIAS_PUSH) {
            if (cuerpo[categoria] === undefined) continue;
            if (typeof cuerpo[categoria] !== "boolean") {
                return res.status(400).json({ mensaje: `"${categoria}" debe ser verdadero o falso` });
            }
            preferencias[categoria] = cuerpo[categoria];
        }
        usuario.preferenciasPush = preferencias;
        await usuario.save();
        res.json({ mensaje: "Preferencias guardadas", preferencias: preferenciasDe(usuario) });
    } catch (error) {
        logger.error("Error al guardar las preferencias de push:", error);
        res.status(500).json({ mensaje: "No se pudieron guardar las preferencias" });
    }
}

// POST /api/push/prueba
async function enviarPrueba(req, res) {
    try {
        if (!push.activo()) {
            return res.status(503).json({ mensaje: "Las notificaciones push todavía no están activadas en el servidor" });
        }
        const enviados = await push.enviarPush(req.usuario.id, {
            titulo: "KollectA",
            cuerpo: "¡Listo! Así te van a llegar los avisos 💖",
            enlace: "/ajustes",
            etiqueta: "prueba"
        });
        if (!enviados) {
            return res.status(404).json({ mensaje: "No hay dispositivos con notificaciones activadas" });
        }
        res.json({ mensaje: "Notificación de prueba enviada", enviados });
    } catch (error) {
        logger.error("Error al enviar el push de prueba:", error);
        res.status(500).json({ mensaje: "No se pudo enviar la prueba" });
    }
}

module.exports = { estadoPush, suscribir, desuscribir, actualizarPreferencias, enviarPrueba };

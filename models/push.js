const mongoose = require("mongoose");

// Notificaciones push (Web Push) de cada dispositivo de la persona.
// Deben coincidir con frontend/src/utils/push.js (lo revisa tests/frontend.test.mjs).

// Qué tipos de aviso se pueden apagar, y qué tipos de notificación entran en cada uno.
const CATEGORIAS_PUSH = ["mensajes", "interacciones", "social", "ordenes", "avisos"];
const CATEGORIA_POR_TIPO = {
    like: "interacciones",
    comentario: "interacciones",
    mencion: "interacciones",
    seguidor: "social",
    solicitud_amistad: "social",
    orden: "ordenes",
    sistema: "avisos",
    moderacion: "avisos"
};
// Un teléfono, una compu, una tablet... más allá de esto se reemplaza la más vieja.
const MAX_DISPOSITIVOS_PUSH = 10;

const suscripcionPushSchema = new mongoose.Schema(
    {
        endpoint: { type: String, required: true, maxlength: 1000 },
        keys: {
            p256dh: { type: String, required: true, maxlength: 200 },
            auth: { type: String, required: true, maxlength: 100 }
        },
        dispositivo: { type: String, default: "", maxlength: 120 },
        creadaEn: { type: Date, default: Date.now }
    },
    { _id: false }
);

const preferenciasPushSchema = new mongoose.Schema(
    Object.fromEntries(CATEGORIAS_PUSH.map((c) => [c, { type: Boolean, default: true }])),
    { _id: false }
);

const PREFERENCIAS_PUSH_POR_OMISION = Object.fromEntries(CATEGORIAS_PUSH.map((c) => [c, true]));

module.exports = {
    suscripcionPushSchema,
    preferenciasPushSchema,
    CATEGORIAS_PUSH,
    CATEGORIA_POR_TIPO,
    MAX_DISPOSITIVOS_PUSH,
    PREFERENCIAS_PUSH_POR_OMISION
};

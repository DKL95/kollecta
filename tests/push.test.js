const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const webpush = require("web-push");

const { iniciarApi, crearCliente, registrarUsuario } = require("./helpers");
const Usuario = require("../models/Usuario");
const push = require("../services/push");

// Suscripción con la forma que da el navegador (PushSubscription.toJSON()).
const suscripcion = (n) => ({
    endpoint: `https://push.ejemplo.test/envio/${n}`,
    keys: { p256dh: `clave-p256dh-${n}`, auth: `auth-${n}` }
});

// Espera a que lleguen los push (se mandan sin frenar la petición).
async function esperar(condicion, ms = 1500) {
    const inicio = Date.now();
    while (Date.now() - inicio < ms) {
        if (condicion()) return true;
        await new Promise((ok) => setTimeout(ok, 20));
    }
    return condicion();
}

describe("Notificaciones push (/api/push)", () => {
    let entorno;
    let api;
    let ana;
    let beto;
    let enviados = [];
    let respuestaFalsa = null; // error que debe "dar" el servicio de push
    const clavesOriginales = { publica: process.env.VAPID_PUBLIC_KEY, privada: process.env.VAPID_PRIVATE_KEY };

    const idDe = (cuenta) => cuenta.usuario._id || cuenta.usuario.id;

    function activarPush() {
        const claves = webpush.generateVAPIDKeys();
        process.env.VAPID_PUBLIC_KEY = claves.publicKey;
        process.env.VAPID_PRIVATE_KEY = claves.privateKey;
        push.usarEnviador(async (destino, cuerpo) => {
            if (respuestaFalsa) throw respuestaFalsa;
            enviados.push({ endpoint: destino.endpoint, ...JSON.parse(cuerpo) });
        });
    }

    before(async () => {
        entorno = await iniciarApi("push");
        api = crearCliente(entorno.url);
        ana = await registrarUsuario(api, { name: "Ana", username: "ana.push" });
        beto = await registrarUsuario(api, { name: "Beto", username: "beto.push" });
    });

    beforeEach(() => {
        enviados = [];
        respuestaFalsa = null;
    });

    after(async () => {
        if (clavesOriginales.publica) process.env.VAPID_PUBLIC_KEY = clavesOriginales.publica;
        else delete process.env.VAPID_PUBLIC_KEY;
        if (clavesOriginales.privada) process.env.VAPID_PRIVATE_KEY = clavesOriginales.privada;
        else delete process.env.VAPID_PRIVATE_KEY;
        push.usarEnviador(null);
        await entorno.detener();
    });

    it("sin claves VAPID el push queda apagado y no rompe nada", async () => {
        delete process.env.VAPID_PUBLIC_KEY;
        delete process.env.VAPID_PRIVATE_KEY;
        push.usarEnviador(null);

        const estado = await api("GET", "/api/push", { token: ana.token });
        assert.equal(estado.status, 200);
        assert.equal(estado.body.activo, false);
        assert.equal(estado.body.clavePublica, null);
        assert.equal((await api("POST", "/api/push/suscripciones", { token: ana.token, json: { suscripcion: suscripcion(0) } })).status, 503);
        assert.equal((await api("GET", "/api/push")).status, 401);
    });

    it("registra el dispositivo sin exponer la suscripción en el perfil", async () => {
        activarPush();
        const estado = (await api("GET", "/api/push", { token: ana.token })).body;
        assert.equal(estado.activo, true);
        assert.equal(estado.clavePublica, process.env.VAPID_PUBLIC_KEY);
        assert.deepEqual(estado.preferencias, { mensajes: true, interacciones: true, social: true, ordenes: true, avisos: true });

        const res = await api("POST", "/api/push/suscripciones", { token: ana.token, json: { suscripcion: suscripcion(1), dispositivo: "iPhone" } });
        assert.equal(res.status, 201);
        assert.equal(res.body.dispositivos, 1);
        // Registrar el mismo dispositivo otra vez no lo duplica.
        assert.equal((await api("POST", "/api/push/suscripciones", { token: ana.token, json: { suscripcion: suscripcion(1) } })).body.dispositivos, 1);

        const yo = await api("GET", "/api/auth/me", { token: ana.token });
        assert.ok(!JSON.stringify(yo.body).includes("push.ejemplo.test"), "la suscripción no debe salir en /auth/me");
        const perfil = await api("GET", "/api/usuarios/ana.push", { token: beto.token });
        assert.ok(!JSON.stringify(perfil.body).includes("push.ejemplo.test"), "la suscripción no debe salir en el perfil");
    });

    it("rechaza suscripciones mal formadas", async () => {
        for (const mala of [
            {},
            { endpoint: "http://inseguro.test/x", keys: { p256dh: "a", auth: "b" } },
            { endpoint: "https://push.ejemplo.test/x", keys: { p256dh: "a" } },
            { endpoint: "no es url", keys: { p256dh: "a", auth: "b" } }
        ]) {
            const res = await api("POST", "/api/push/suscripciones", { token: ana.token, json: { suscripcion: mala } });
            assert.equal(res.status, 400, JSON.stringify(mala));
        }
    });

    it("un mensaje de chat le llega a los demás, con enlace al chat", async () => {
        const conversacion = (await api("POST", `/api/mensajes/conversaciones/${idDe(ana)}`, { token: beto.token })).body;
        const res = await api("POST", `/api/mensajes/${conversacion._id}`, { token: beto.token, json: { texto: "¿Cambias tu PC de Nayeon?" } });
        assert.equal(res.status, 201);

        assert.ok(await esperar(() => enviados.length === 1), "debió mandarse 1 push");
        assert.equal(enviados[0].titulo, "Beto");
        assert.equal(enviados[0].cuerpo, "¿Cambias tu PC de Nayeon?");
        assert.equal(enviados[0].enlace, `/mensajes?c=${conversacion._id}`);
        assert.equal(enviados[0].etiqueta, `chat-${conversacion._id}`);
    });

    it("los likes mandan push, salvo que la persona apague esa categoría", async () => {
        const publicacion = await api("POST", "/api/publicaciones", { token: ana.token, form: { texto: "Mi colección nueva", grupo: "TWICE" } });
        assert.equal(publicacion.status, 201);
        const id = (publicacion.body.publicacion || publicacion.body).id;

        await api("POST", `/api/publicaciones/${id}/like`, { token: beto.token });
        assert.ok(await esperar(() => enviados.length === 1), "debió mandarse el push del like");
        assert.equal(enviados[0].enlace, `/publicaciones/${id}`);

        const pref = await api("PUT", "/api/push/preferencias", { token: ana.token, json: { interacciones: false } });
        assert.equal(pref.status, 200);
        assert.equal(pref.body.preferencias.interacciones, false);
        assert.equal(pref.body.preferencias.mensajes, true);

        enviados = [];
        await api("POST", `/api/publicaciones/${id}/like`, { token: beto.token }); // quita el like
        await api("POST", `/api/publicaciones/${id}/like`, { token: beto.token }); // lo vuelve a dar
        await new Promise((ok) => setTimeout(ok, 300));
        assert.equal(enviados.length, 0, "con interacciones apagadas no debe llegar nada");

        assert.equal((await api("PUT", "/api/push/preferencias", { token: ana.token, json: { interacciones: "no" } })).status, 400);
        await api("PUT", "/api/push/preferencias", { token: ana.token, json: { interacciones: true } });
    });

    it("push de prueba y limpieza de dispositivos dados de baja (410)", async () => {
        const prueba = await api("POST", "/api/push/prueba", { token: ana.token });
        assert.equal(prueba.status, 200);
        assert.equal(prueba.body.enviados, 1);

        respuestaFalsa = Object.assign(new Error("Gone"), { statusCode: 410 });
        await api("POST", "/api/push/prueba", { token: ana.token });
        const usuario = await Usuario.findById(idDe(ana)).select("+suscripcionesPush").lean();
        assert.equal(usuario.suscripcionesPush.length, 0, "la suscripción vencida se borra");

        respuestaFalsa = null;
        assert.equal((await api("POST", "/api/push/prueba", { token: ana.token })).status, 404);
    });

    it("un mismo dispositivo solo queda en una cuenta y se guardan máx. 10", async () => {
        await api("POST", "/api/push/suscripciones", { token: ana.token, json: { suscripcion: suscripcion(50) } });
        await api("POST", "/api/push/suscripciones", { token: beto.token, json: { suscripcion: suscripcion(50) } });
        const deAna = await Usuario.findById(idDe(ana)).select("+suscripcionesPush").lean();
        assert.equal(deAna.suscripcionesPush.length, 0);

        for (let i = 100; i < 112; i++) {
            await api("POST", "/api/push/suscripciones", { token: ana.token, json: { suscripcion: suscripcion(i) } });
        }
        const despues = await Usuario.findById(idDe(ana)).select("+suscripcionesPush").lean();
        assert.equal(despues.suscripcionesPush.length, 10);
        assert.equal(despues.suscripcionesPush[0].endpoint, suscripcion(102).endpoint, "se olvidan los más viejos");

        const baja = await api("DELETE", "/api/push/suscripciones", { token: ana.token, json: { endpoint: suscripcion(111).endpoint } });
        assert.equal(baja.status, 200);
        const final = await Usuario.findById(idDe(ana)).select("+suscripcionesPush").lean();
        assert.equal(final.suscripcionesPush.length, 9);
    });
});

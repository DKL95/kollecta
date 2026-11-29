/* ==========================================================================
   Las cuentas DEMO le dan like a todas las publicaciones de una persona.
   Usa la API igual que una persona y no quita likes que ya existan
   (el endpoint de like es un interruptor, así que primero revisa meGusta).
   Se puede correr las veces que quieras: solo agrega los likes que falten.

   Uso:
     npm run likes-demo -- <username>
     DEMO_URL=http://127.0.0.1:3999 npm run likes-demo -- <username>   (local)
   Por omisión usa https://kollecta.onrender.com. Las contraseñas salen de
   scripts/demo/.cuentas-demo.json (ignorado por Git), que crea sembrar-demo.
   ========================================================================== */

const fs = require("fs");
const path = require("path");

const BASE = (process.env.DEMO_URL || "https://kollecta.onrender.com").replace(/\/$/, "");
const ARCHIVO_CUENTAS = path.join(__dirname, ".cuentas-demo.json");

async function api(metodo, ruta, { token, json } = {}) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    if (json !== undefined) headers["Content-Type"] = "application/json";
    for (let intento = 0; intento < 3; intento++) {
        const r = await fetch(BASE + ruta, { method: metodo, headers, body: json === undefined ? undefined : JSON.stringify(json) });
        const data = await r.json().catch(() => ({}));
        if (r.status >= 500 && intento < 2) {
            await new Promise((ok) => setTimeout(ok, 1500));
            continue;
        }
        if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status} ${data.mensaje || ""}`);
        return data;
    }
}

async function main() {
    let username = String(process.argv[2] || "").replace(/^@/, "").trim();
    if (!username) {
        console.error("Falta el usuario. Uso: npm run likes-demo -- <username>");
        process.exit(1);
    }
    if (!fs.existsSync(ARCHIVO_CUENTAS)) {
        console.error(`No existe ${ARCHIVO_CUENTAS}. Primero corre npm run sembrar-demo.`);
        process.exit(1);
    }
    const datos = JSON.parse(fs.readFileSync(ARCHIVO_CUENTAS, "utf8"))[BASE];
    if (!datos?.cuentas?.length) {
        console.error(`No hay cuentas demo guardadas para ${BASE}.`);
        process.exit(1);
    }

    console.log(`Servidor: ${BASE} · publicaciones de @${username}`);

    // Confirmar el usuario con la primera cuenta que entre. Si no existe tal cual,
    // se busca: con una sola coincidencia exacta (sin importar mayúsculas) se usa esa;
    // si no, se muestran las parecidas para elegir.
    for (const email of datos.cuentas) {
        let token;
        try {
            token = (await api("POST", "/api/auth/login", { json: { email, password: datos.password } })).token;
        } catch {
            continue;
        }
        try {
            await api("GET", `/api/usuarios/${encodeURIComponent(username)}`, { token });
        } catch {
            const buscar = async (q) => (await api("GET", `/api/usuarios?q=${encodeURIComponent(q)}`, { token })).usuarios || [];
            let parecidos = await buscar(username);
            if (!parecidos.length) parecidos = await buscar(username.replace(/[^a-z0-9]/gi, "").slice(0, 4));
            const exacto = parecidos.filter((u) => String(u.username).toLowerCase() === username.toLowerCase());
            if (exacto.length === 1) {
                username = exacto[0].username;
                console.log(`  (se usa @${username})`);
            } else {
                console.error(`\nNo existe @${username}.`);
                if (parecidos.length) {
                    console.error("Cuentas parecidas:");
                    for (const u of parecidos.slice(0, 10)) console.error(`  @${u.username}  (${u.nombre || ""})`);
                } else {
                    console.error("Tampoco hay cuentas parecidas. Revisa tu usuario en tu perfil.");
                }
                process.exitCode = 1;
                return;
            }
        }
        break;
    }

    let nuevos = 0;
    let yaEstaban = 0;
    let totalPublicaciones = 0;

    for (const email of datos.cuentas) {
        let sesion;
        try {
            sesion = await api("POST", "/api/auth/login", { json: { email, password: datos.password } });
        } catch (error) {
            console.log(`  ✗ ${email}: no pudo iniciar sesión (${error.message})`);
            continue;
        }
        const token = sesion.token;
        const { publicaciones } = await api("GET", `/api/usuarios/${encodeURIComponent(username)}/publicaciones`, { token });
        totalPublicaciones = publicaciones.length;

        let deEsta = 0;
        for (const p of publicaciones) {
            if (p.meGusta) {
                yaEstaban++;
                continue;
            }
            await api("POST", `/api/publicaciones/${p.id}/like`, { token });
            deEsta++;
            nuevos++;
        }
        console.log(`  ♥ ${sesion.usuario?.username || email}: ${deEsta} likes nuevos`);
    }

    console.log(`\nListo: ${totalPublicaciones} publicaciones, ${nuevos} likes nuevos (${yaEstaban} ya estaban).`);
}

main().catch((error) => {
    console.error("Error:", error.message);
    process.exit(1);
});

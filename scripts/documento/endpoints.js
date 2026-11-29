/* ==========================================================================
   Catálogo de endpoints para el documento técnico (docs/KollectA-documento-tecnico.pdf).

   generarDocumento.js compara esta lista con las rutas reales de routes/*.js y
   falla si falta o sobra alguna, así que no se puede desfasar del código.

   acceso: "publico" | "token" | "moderador" | "administrador" | "firmado"
   ========================================================================== */

const E = (metodo, ruta, acceso, descripcion, entrada = "—", respuesta = "—") => ({
    metodo,
    ruta,
    acceso,
    descripcion,
    entrada,
    respuesta
});

module.exports = [
    {
        grupo: "Autenticación",
        base: "/api/auth",
        archivo: "authRoutes.js",
        endpoints: [
            E("POST", "/register", "publico", "Crea una cuenta y abre sesión.",
                "multipart: name, username, email, password, bias?, descripcion?, fotoPerfil?",
                "201 { token, usuario }"),
            E("POST", "/login", "publico", "Inicia sesión. Rechaza cuentas baneadas o suspendidas.",
                "{ email, password }", "{ token, usuario }"),
            E("GET", "/me", "token", "Datos del usuario de la sesión (renueva la cookie de imágenes).", "—", "{ usuario }"),
            E("POST", "/logout", "token", "Cierra sesión: borra la cookie de imágenes.", "—", "{ mensaje }")
        ]
    },
    {
        grupo: "Usuarios y amistades",
        base: "/api/usuarios",
        archivo: "usuarioRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Busca usuarios por nombre o username.", "query: q", "{ usuarios }"),
            E("PUT", "/me", "token", "Edita el perfil propio.",
                "multipart: nombre?, descripcion?, gruposFavoritos?, fotoPerfil?", "{ mensaje, usuario }"),
            E("GET", "/me/amigos", "token", "Lista de amigos de la sesión.", "—", "{ amigos }"),
            E("GET", "/:username", "token", "Perfil público de un usuario.", "—", "{ usuario }"),
            E("PUT", "/me/banner", "token", "Personaliza el banner del perfil: color, textura, logo de un grupo, animación o imagen propia (también animada).",
                "multipart: color?, textura?, logo?, animado?, quitarImagen?, portada? (imagen; GIF/WebP animado se permite)", "{ mensaje, usuario }"),
            E("PUT", "/me/avatar", "token", "Guarda el avatar personalizable (piel, ojos, cabello, ropa, accesorio, fondo…). Lo que falte toma el valor inicial.",
                "{ avatar: { piel?, ojos?, colorOjos?, cejas?, boca?, cabello?, colorCabello?, ropa?, colorRopa?, accesorio?, mejillas?, fondo? } }", "{ mensaje, usuario }"),
            E("POST", "/me/stickers", "token", "Guarda un sticker propio (expresión, gesto y texto) para mandarlo con el avatar. Máximo 30; requiere tener avatar.",
                "{ expresion?, gesto?, texto? (≤ 20) }", "201 { mensaje, sticker, usuario }"),
            E("DELETE", "/me/stickers/:id", "token", "Borra uno de mis stickers guardados.", "—", "{ mensaje, usuario }"),
            E("GET", "/:username/publicaciones", "token", "Publicaciones de un usuario.", "—", "{ publicaciones }"),
            E("GET", "/:username/amistad", "token", "Estado de amistad con ese usuario (ninguna, enviada, recibida, amigos).", "—", "{ estado: self|none|friends|…, solicitudId? }"),
            E("POST", "/:username/solicitud", "token", "Envía una solicitud de amistad.", "—", "201 { mensaje, solicitud }"),
            E("GET", "/solicitudes/recibidas", "token", "Solicitudes de amistad pendientes que recibí.", "—", "{ solicitudes }"),
            E("GET", "/solicitudes/enviadas", "token", "Solicitudes de amistad pendientes que envié.", "—", "{ solicitudes }"),
            E("POST", "/solicitudes/:id/aceptar", "token", "Acepta una solicitud (solo el destinatario).", "—", "{ mensaje, amistad }"),
            E("POST", "/solicitudes/:id/rechazar", "token", "Rechaza una solicitud (solo el destinatario).", "—", "{ mensaje }"),
            E("DELETE", "/solicitudes/:id", "token", "Cancela una solicitud que envié.", "—", "{ mensaje }"),
            E("DELETE", "/:id/amigo", "token", "Elimina a un amigo.", "—", "{ mensaje }")
        ]
    },
    {
        grupo: "Publicaciones, comentarios y respuestas",
        base: "/api/publicaciones",
        archivo: "publicacionRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Feed de publicaciones visibles.", "query: grupo?", "{ publicaciones }"),
            E("POST", "/", "token", "Crea una publicación con texto, imágenes y videos.",
                "multipart: texto (≤1000), grupo?, gif? (JSON), sticker? (JSON: expresion, gesto, texto), imagenes[] (≤10), videos[] (≤5)", "201 { mensaje, publicacion }"),
            E("GET", "/:id", "token", "Una publicación.", "—", "{ publicacion }"),
            E("PUT", "/:id", "token", "Edita una publicación (solo el autor).",
                "multipart: texto?, grupo?, imagenesEliminadas?, videosEliminados?, imagenes[]?, videos[]?", "{ mensaje, publicacion }"),
            E("DELETE", "/:id", "token", "Borra una publicación con sus comentarios y archivos (solo el autor).", "—", "{ mensaje }"),
            E("POST", "/:id/like", "token", "Da o quita like.", "—", "{ publicacion }"),
            E("GET", "/:id/comentarios", "token", "Comentarios de la publicación con sus respuestas.", "—", "{ comentarios, totalComentarios }"),
            E("POST", "/:id/comentarios", "token", "Comenta una publicación (texto, emojis y/o GIF).", "{ texto?, gif? }", "201 { mensaje, comentario, totalComentarios }"),
            E("PUT", "/:id/comentarios/:comentarioId", "token", "Edita un comentario propio.", "{ texto }", "{ mensaje, comentario }"),
            E("DELETE", "/:id/comentarios/:comentarioId", "token", "Borra un comentario (autor del comentario o de la publicación).", "—", "{ mensaje }"),
            E("POST", "/:id/comentarios/:comentarioId/like", "token", "Da o quita like a un comentario.", "—", "{ mensaje, comentario: { totalLikes, meGusta } }"),
            E("POST", "/:id/comentarios/:comentarioId/respuestas", "token", "Responde a un comentario.", "{ texto?, gif?, responderA? }", "201 { mensaje, respuesta, totalComentarios }"),
            E("PUT", "/:id/comentarios/:comentarioId/respuestas/:respuestaId", "token", "Edita una respuesta propia.", "{ texto }", "{ mensaje, respuesta }"),
            E("DELETE", "/:id/comentarios/:comentarioId/respuestas/:respuestaId", "token", "Borra una respuesta.", "—", "{ mensaje }"),
            E("POST", "/:id/comentarios/:comentarioId/respuestas/:respuestaId/like", "token", "Da o quita like a una respuesta.", "—", "{ mensaje, respuesta: { totalLikes, meGusta } }")
        ]
    },
    {
        grupo: "Colección personal",
        base: "/api/coleccion",
        archivo: "coleccionRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Mi colección.", "—", "documento coleccion { usuario, articulos[] }"),
            E("GET", "/usuario/:usuarioId", "token", "Colección de otro usuario.", "—", "{ usuario, articulos }"),
            E("GET", "/galeria/:username", "token", "Galería 3D de una persona: su decoración, la pieza del pedestal y hasta 48 piezas (lo más nuevo primero).", "—",
                "{ usuario, esMia, galeria: { tema, marco, luz, particulas, titulo, destacada }, vista (cómo me gusta verlas), destacada, piezas: [{ id, titulo, grupo, categoria, imagen, estado, valorEstimado, descripcion }], totalPiezas, maxPiezas }"),
            E("PUT", "/galeria", "token", "Decora mi galería 3D (solo cambia lo que se manda; la destacada debe ser de mi colección).",
                "{ tema?, marco?, luz?, particulas?, titulo? (≤ 40), destacada? (id o null) }", "{ mensaje, galeria } · 400"),
            E("PUT", "/galeria/vista", "token", "Guarda cómo me gusta ver las galerías: 3D o lista, velocidad del recorrido automático y mi estilo favorito para las de otros.",
                "{ decoracion? (dueno|mia), tema?, marco?, luz?, particulas?, modo? (3d|lista), velocidad? (lenta|normal|rapida), recorridoAlEntrar? }", "{ mensaje, vista } · 400"),
            E("GET", "/articulos/:articuloId", "token", "Una pieza de colección y su dueño.", "—", "{ articulo, esMio, propietario }"),
            E("POST", "/articulos", "token", "Agrega una pieza a mi colección.",
                "multipart: titulo, grupo, categoria, descripcion?, valorEstimado?, estado?, imagenes[] (≤10)", "201 { mensaje, coleccion, articulo }"),
            E("POST", "/articulos/:articuloId/imagenes", "token", "Agrega fotos a una pieza propia.", "multipart: imagenes[] (≤10 en total)", "201 { mensaje, articulo }"),
            E("PUT", "/articulos/:articuloId", "token", "Edita los datos de una pieza propia.",
                "{ titulo?, grupo?, categoria?, descripcion?, valorEstimado?, estado? }", "{ mensaje, articulo }"),
            E("DELETE", "/articulos/:articuloId", "token", "Borra una pieza propia.", "—", "{ mensaje }")
        ]
    },
    {
        grupo: "Archivos",
        base: "/api",
        archivo: "imagenRoutes.js / videoRoutes.js",
        endpoints: [
            E("GET", "/imagenes/:id", "token", "Devuelve una imagen guardada en MongoDB. Acepta el token por header o la cookie de imágenes (ver nota de seguridad).", "header Bearer o cookie kollecta_medios", "binario (image/*)"),
            E("GET", "/videos/:id/playback-url", "token", "Genera una URL firmada y temporal para reproducir un video.", "—", "{ url }"),
            E("GET", "/videos/:id", "firmado", "Transmite el video por rangos (HTTP 206).", "query: token (firmado) o header Bearer", "binario (video/*)")
        ]
    },
    {
        grupo: "GIFs",
        base: "/api/gifs",
        archivo: "gifRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Busca GIFs en GIPHY a través del back end (la llave no llega al navegador). Sin q regresa tendencias.",
                "query: q?, limite? (≤50)", "{ gifs: [{ id, url, preview, ancho, alto, titulo }] }")
        ]
    },
    {
        grupo: "Mensajes y chats grupales",
        base: "/api/mensajes",
        archivo: "mensajeRoutes.js",
        endpoints: [
            E("GET", "/conversaciones", "token", "Mis conversaciones con su último mensaje y los mensajes pendientes de cada una.", "—", "[ conversacion + noLeidos ]"),
            E("POST", "/conversaciones/:usuarioId", "token", "Abre (o crea) el chat directo con un usuario.", "—", "conversacion"),
            E("GET", "/no-leidos", "token", "Total de mensajes sin leer.", "—", "{ noLeidos }"),
            E("GET", "/:conversacionId", "token", "Mensajes de una conversación (y los marca como leídos).", "—", "[ mensaje ]"),
            E("POST", "/:conversacionId", "token", "Envía un mensaje (texto, emojis, GIF y/o sticker del avatar), opcionalmente como respuesta a otro mensaje del mismo chat. También se emite por Socket.IO.", "{ texto?, gif?, sticker? { expresion, gesto, texto }, respondeA? }", "201 mensaje (con la cita en respondeA)"),
            E("PATCH", "/:conversacionId/leidos", "token", "Marca como leído lo recibido en un chat abierto (actualiza contadores y palomitas).", "—", "{ mensaje }"),
            E("PATCH", "/:conversacionId/mensajes/:mensajeId", "token", "Edita el texto de un mensaje propio (queda marcado como editado).", "{ texto }", "mensaje"),
            E("DELETE", "/:conversacionId/mensajes/:mensajeId", "token", "Borra un mensaje propio para todos.", "—", "{ mensaje }"),
            E("PATCH", "/:conversacionId/silenciar", "token", "Silencia o reactiva las notificaciones de un chat.", "—", "{ silenciada, mensaje }"),
            E("DELETE", "/:conversacionId", "token", "Quita la conversación de mi lista.", "—", "{ mensaje }"),
            E("POST", "/grupos", "token", "Crea un chat grupal.", "{ nombre, participantes[] }", "201 conversacion"),
            E("PATCH", "/grupos/:conversacionId", "token", "Renombra un chat grupal.", "{ nombre }", "conversacion"),
            E("POST", "/grupos/:conversacionId/participantes", "token", "Agrega personas al grupo.", "{ usuarios[] }", "conversacion"),
            E("DELETE", "/grupos/:conversacionId/participantes/:usuarioId", "token", "Saca a alguien del grupo o sale de él.", "—", "{ mensaje }")
        ]
    },
    {
        grupo: "Notificaciones",
        base: "/api/notificaciones",
        archivo: "notificacionRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Mis notificaciones.", "—", "{ notificaciones, noLeidas }"),
            E("PATCH", "/:id/leida", "token", "Marca una notificación como leída.", "—", "{ notificacion }"),
            E("PATCH", "/leidas/todas", "token", "Marca todas como leídas.", "—", "{ mensaje }"),
            E("DELETE", "/:id", "token", "Borra una notificación propia.", "—", "{ mensaje }")
        ]
    },
    {
        grupo: "Notificaciones push",
        base: "/api/push",
        archivo: "pushRoutes.js",
        endpoints: [
            E("GET", "/", "token", "¿Está activo el push en el servidor?, clave pública VAPID, mis preferencias y cuántos dispositivos tengo.", "—",
                "{ activo, clavePublica, preferencias: { mensajes, interacciones, social, ordenes, avisos }, dispositivos }"),
            E("POST", "/suscripciones", "token", "Registra este dispositivo para recibir push (máx. 10; se olvida el más viejo).",
                "{ suscripcion: { endpoint (https), keys: { p256dh, auth } }, dispositivo? }", "201 { mensaje, dispositivos } · 400 · 503 sin claves"),
            E("DELETE", "/suscripciones", "token", "Da de baja este dispositivo.", "{ endpoint }", "{ mensaje }"),
            E("PUT", "/preferencias", "token", "Qué tipos de push quiero recibir.", "{ mensajes?, interacciones?, social?, ordenes?, avisos? } (booleanos)", "{ mensaje, preferencias } · 400"),
            E("POST", "/prueba", "token", "Me manda un push de prueba a todos mis dispositivos.", "—", "{ mensaje, enviados } · 404 sin dispositivos · 503")
        ]
    },
    {
        grupo: "Marketplace (productos)",
        base: "/api/productos",
        archivo: "productoRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Productos activos del marketplace.", "query: tipo?, grupo?, categoria?, q?, vendedor=yo?", "{ productos }"),
            E("POST", "/", "token", "Publica un producto en venta o intercambio.",
                "multipart: titulo, grupo, categoria, condicion, precio?, disponibleCompra, disponibleIntercambio, busca?, imagenes[]; desdeColeccion?, fotosCopiadas?",
                "201 { mensaje, producto }"),
            E("GET", "/:id", "token", "Detalle de un producto.", "—", "{ producto }"),
            E("PUT", "/:id", "token", "Edita mi producto; reactivar: true lo vuelve a publicar.", "{ campos a cambiar, reactivar? }", "{ mensaje, producto }"),
            E("DELETE", "/:id", "token", "Retira mi producto y cierra sus solicitudes pendientes.", "—", "{ mensaje }")
        ]
    },
    {
        grupo: "Órdenes y disputas",
        base: "/api/ordenes",
        archivo: "ordenRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Mis compras o mis ventas.", "query: rol=comprador|vendedor, estado?", "{ ordenes }"),
            E("POST", "/", "token", "Solicita una compra o propone un intercambio.",
                "{ productoId, tipo: compra|intercambio, entrega: envio|en_persona, nota?, ofrecidos[]? }", "201 { mensaje, orden }"),
            E("GET", "/resumen/:username", "token", "Reputación del vendedor: operaciones, promedio, distribución y reseñas.", "—", "{ operaciones, calificaciones, promedio, distribucion, resenas }"),
            E("GET", "/disputas", "moderador", "Cola de disputas.", "query: estado=abiertas|resueltas", "{ disputas }"),
            E("GET", "/:id", "token", "Detalle de una orden (participantes o moderación).", "—", "{ orden }"),
            E("PATCH", "/:id/estado", "token", "Avanza la orden: aceptada, rechazada, enviada, recibida, completada o cancelada (según quién la pide). Bloqueado si hay disputa abierta.",
                "{ estado, nota? }", "{ mensaje, orden }"),
            E("DELETE", "/:id", "token", "El comprador retira su solicitud pendiente.", "—", "{ mensaje }"),
            E("POST", "/:id/calificacion", "token", "El comprador califica al vendedor (orden completada).", "{ estrellas: 1-5, comentario? }", "{ mensaje, orden }"),
            E("POST", "/:id/disputa", "token", "Abre una disputa y congela la orden.",
                "{ motivo: no_llego|no_corresponde|falsificacion|no_responde|otro, detalle }", "201 { mensaje, orden }"),
            E("PATCH", "/:id/disputa", "moderador", "Resuelve la disputa (sin conflicto de interés).",
                "{ accion: cancelar|completar|continuar, nota }", "{ mensaje, orden }")
        ]
    },
    {
        grupo: "Denuncias",
        base: "/api/denuncias",
        archivo: "denunciaRoutes.js",
        endpoints: [
            E("POST", "/", "token", "Denuncia una publicación, comentario, respuesta, mensaje, producto, Klip o cuenta.",
                "{ tipo, objetivo, motivo, detalle? }", "201 { mensaje, denuncia }"),
            E("GET", "/mias", "token", "Mis denuncias y su estado.", "—", "{ denuncias }"),
            E("GET", "/", "moderador", "Cola de denuncias.", "query: estado?, tipo?, motivo?", "{ denuncias, pendientes }"),
            E("PATCH", "/:id", "moderador", "Toma o resuelve una denuncia y aplica la sanción.",
                "{ estado, accion?, nota?, dias? }", "{ mensaje, denuncia | cerradas }")
        ]
    },
    {
        grupo: "Moderación",
        base: "/api/moderacion",
        archivo: "moderacionRoutes.js",
        endpoints: [
            E("GET", "/resumen", "moderador", "Pendientes para el menú (denuncias + disputas + solicitudes de grupo).", "—", "{ pendientes, denuncias, disputas, grupos }"),
            E("GET", "/usuarios", "moderador", "Busca cuentas para moderar.", "query: q?, estado=suspendidos|baneados?, rol?", "{ usuarios }"),
            E("POST", "/usuarios/:id/suspension", "moderador", "Suspende una cuenta de 1 a 30 días.", "{ dias, motivo }", "{ mensaje, hasta }"),
            E("DELETE", "/usuarios/:id/suspension", "moderador", "Levanta una suspensión.", "{ motivo? }", "{ mensaje }"),
            E("PATCH", "/contenido/:tipo/:id", "moderador", "Oculta o vuelve a mostrar contenido.", "{ oculto, motivo }", "{ mensaje }"),
            E("GET", "/bitacora", "moderador", "Bitácora de acciones de moderación.", "query: moderador?, accion?", "{ registros }")
        ]
    },
    {
        grupo: "Tareas",
        base: "/api/tareas",
        archivo: "tareaRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Tareas diarias, semanales y logros con mi avance (abrirla cuenta para la diaria de visita).", "—",
                "{ tareas: [{ id, tipo, titulo, descripcion, meta, progreso, completada, reclamada, recompensa }], porReclamar, reinicioEn }"),
            E("POST", "/:id/reclamar", "token", "Reclama una tarea terminada: sortea su sobre en el servidor y lo agrega al álbum.", "—",
                "{ mensaje, estampitas: [{ id, nueva }], seriesNuevas } · 400 sin terminar · 409 ya reclamada")
        ]
    },
    {
        grupo: "Estampitas",
        base: "/api/estampitas",
        archivo: "estampitaRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Mi álbum de estampitas.", "—", "{ album: [{ id, cantidad }], distintas, total, repetidas, seriesCompletas }"),
            E("GET", "/:username", "token", "Álbum de otra persona (solo lectura).", "—", "{ username, album, distintas, total, repetidas, seriesCompletas }")
        ]
    },
    {
        grupo: "Minijuegos",
        base: "/api/juegos",
        archivo: "juegoRoutes.js",
        endpoints: [
            E("POST", "/:juego/partidas", "token", "Guarda una partida (snake, tiendita o memorama): actualiza el récord y avanza las tareas. Rechaza puntajes imposibles y partidas seguidas en menos de 3 s.",
                "{ puntos (entero) }", "201 { mensaje, puntos, mejor, nuevoRecord, partidas } · 400 · 429"),
            E("GET", "/:juego/ranking", "token", "Los 10 mejores puntajes del juego y mi lugar.", "—", "{ ranking: [{ usuario, mejor }], mio: { mejor, partidas, lugar } }")
        ]
    },
    {
        grupo: "Historias",
        base: "/api/historias",
        archivo: "historiaRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Historias vigentes agrupadas por persona: las mías primero, luego las no vistas y las de amigos.", "query: autor? (username)",
                "{ grupos: [{ autor, historias: [{ id, tipo, medio, texto, fondo, duracion, fecha, expiraEn, vista, totalVistas? }], todasVistas, esAmigo }] }"),
            E("POST", "/", "token", "Sube una historia de 24 h: foto (≤ 5 MB), video (≤ 15 s y 10 MB) o texto sobre un fondo. Máx. 10 a la vez.",
                "multipart: medio? (imagen o video), texto? (≤ 200), fondo?, duracion? (s, si el video no la trae)", "201 { historia } · 400 · 507 sin espacio"),
            E("POST", "/:id/vista", "token", "Marca la historia como vista (una vez por persona; no cuenta al autor).", "—", "{ ok } · 404 vencida"),
            E("GET", "/:id/vistas", "token", "Quién vio mi historia (solo su autor).", "—", "{ vistas: [{ usuario, fecha }] } · 403"),
            E("DELETE", "/:id", "token", "Borra una historia y su archivo (su autor o moderador+).", "—", "{ mensaje } · 403")
        ]
    },
    {
        grupo: "Klips",
        base: "/api/klips",
        archivo: "klipRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Feed de Klips del más nuevo al más viejo, de 8 en 8.", "query: antes? (cursor), autor? (username), grupo?",
                "{ klips: [{ id, video, texto, grupo, duracion, fecha, autor, totalLikes, meGusta, totalComentarios, reproducciones, esMio }], siguiente }"),
            E("POST", "/", "token", "Sube un Klip (video ≤ 60 s y 15 MB; la duración se lee del archivo). Máx. 20 por persona.",
                "multipart: video, texto? (≤ 300), grupo?, duracion?", "201 { klip } · 400 · 507 sin espacio"),
            E("GET", "/:id", "token", "Un Klip.", "—", "{ klip } · 404"),
            E("PUT", "/:id", "token", "Edita la descripción y el grupo (solo su autor).", "{ texto?, grupo? }", "{ klip } · 403"),
            E("DELETE", "/:id", "token", "Borra el Klip y su video de GridFS (su autor o moderador+).", "—", "{ mensaje } · 403"),
            E("POST", "/:id/like", "token", "Da o quita me gusta (avisa al autor).", "—", "{ meGusta, totalLikes }"),
            E("POST", "/:id/reproduccion", "token", "Suma una reproducción (no cuenta las del autor).", "—", "{ ok }"),
            E("GET", "/:id/comentarios", "token", "Comentarios del Klip.", "—", "{ comentarios: [{ id, texto, fecha, autor, esMio }] }"),
            E("POST", "/:id/comentarios", "token", "Comenta un Klip (avisa al autor).", "{ texto (≤ 300) }", "201 { comentario, totalComentarios }"),
            E("DELETE", "/:id/comentarios/:comentarioId", "token", "Borra un comentario (quien lo escribió, el dueño del Klip o moderador+).", "—", "{ mensaje, totalComentarios } · 403")
        ]
    },
    {
        grupo: "Grupos K-pop",
        base: "/api/grupos",
        archivo: "grupoRoutes.js",
        endpoints: [
            E("GET", "/", "publico", "Catálogo de grupos: los fijos de la app más los aprobados.", "—", "{ grupos }"),
            E("POST", "/", "token", "Solicita un grupo nuevo (queda pendiente). Moderador+ lo crea ya aprobado.",
                "multipart: nombre, fandom?, agencia?, integrantes?, debut?, descripcion?, imagenes? (logo), portada?",
                "201 { mensaje, grupo }"),
            E("GET", "/solicitudes/mias", "token", "Mis solicitudes de grupo y su estado.", "—", "{ solicitudes }"),
            E("DELETE", "/solicitudes/:id", "token", "Cancela una solicitud propia que sigue pendiente.", "—", "{ mensaje }"),
            E("GET", "/solicitudes", "moderador", "Cola de solicitudes de grupo.", "query: estado=pendiente|aprobado|rechazado|todas", "{ solicitudes }"),
            E("PATCH", "/solicitudes/:id", "moderador", "Aprueba o rechaza una solicitud y avisa a quien la envió.",
                "{ decision: aprobar|rechazar, motivo? (obligatorio al rechazar) }", "{ mensaje, grupo }"),
            E("PUT", "/:id", "moderador", "Edita un grupo (también los fijos): datos, logo y portada. Al renombrarlo actualiza publicaciones, productos, colecciones y seguidores.",
                "multipart: nombre?, fandom?, agencia?, integrantes?, debut?, descripcion?, imagenes? (logo), portada?, quitarImagen?, quitarPortada?",
                "{ mensaje, grupo }")
        ]
    },
    {
        grupo: "Administración",
        base: "/api/admin",
        archivo: "adminRoutes.js",
        endpoints: [
            E("GET", "/usuarios", "administrador", "Lista usuarios con su rol.", "query: q?, rol?", "{ usuarios }"),
            E("PATCH", "/usuarios/:id/rol", "administrador", "Cambia el rol de una cuenta.", "{ rol: usuario|moderador|administrador }", "{ mensaje, usuario }"),
            E("PATCH", "/usuarios/:id/estado", "administrador", "Banea o reactiva una cuenta.", "{ activo, motivo }", "{ mensaje }")
        ]
    },
    {
        grupo: "Reportes",
        base: "/api/reportes",
        archivo: "reporteRoutes.js",
        endpoints: [
            E("GET", "/", "token", "Reportes disponibles según el rol de la sesión.", "—", "{ rol, reportes }"),
            E("GET", "/:id", "token", "Ejecuta un reporte (agregaciones con $lookup entre colecciones).", "query: desde?, hasta? o meses?", "{ reporte, generado }")
        ]
    }
];

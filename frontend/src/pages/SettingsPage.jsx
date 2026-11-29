import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../api/client";
import { UserAvatar } from "../components/Avatar";
import Icon from "../components/Icon";
import RoleBadge from "../components/RoleBadge";
import { useAuth } from "../context/AuthContext";
import useInstalarApp from "../hooks/useInstalarApp";
import { esModerador } from "../utils/roles";
import { useSonidoActivo } from "../utils/sonido";
import { CATEGORIAS_PUSH, activarPush, desactivarPush, permisoPush, soportePush, suscripcionActual } from "../utils/push";

function Interruptor({ encendido }) {
  return (
    <span className={`settings-switch ${encendido ? "on" : ""}`} aria-hidden="true">
      <span />
    </span>
  );
}

function FilaFija({ icono, titulo, detalle }) {
  return (
    <div className="settings-row static">
      <span className="settings-ic">
        <Icon name={icono} size={18} />
      </span>
      <span className="settings-text">
        <span className="settings-title">{titulo}</span>
        {detalle && <span className="settings-detail">{detalle}</span>}
      </span>
    </div>
  );
}

// Notificaciones push en este teléfono/compu: activar, elegir qué avisos y mandar una prueba.
function NotificacionesPush() {
  const soporte = soportePush();
  const [estado, setEstado] = useState(null); // respuesta de GET /push
  const [aqui, setAqui] = useState(false); // ¿este dispositivo ya está suscrito?
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    let cancelado = false;
    Promise.all([apiRequest("/push"), suscripcionActual().catch(() => null)])
      .then(([datos, suscripcion]) => {
        if (cancelado) return;
        setEstado(datos);
        setAqui(Boolean(suscripcion) && permisoPush() === "granted");
      })
      .catch(() => !cancelado && setEstado({ activo: false }));
    return () => {
      cancelado = true;
    };
  }, []);

  async function alternar() {
    setOcupado(true);
    setAviso("");
    try {
      if (aqui) {
        await desactivarPush();
        setAqui(false);
      } else {
        await activarPush(estado?.clavePublica);
        setAqui(true);
        setAviso("¡Listo! Te avisaremos aunque KollectA esté cerrada.");
      }
    } catch (err) {
      setAviso(err.message);
    } finally {
      setOcupado(false);
    }
  }

  async function cambiarCategoria(id) {
    const anterior = estado.preferencias;
    const nuevas = { ...anterior, [id]: !anterior[id] };
    setEstado((e) => ({ ...e, preferencias: nuevas }));
    try {
      const datos = await apiRequest("/push/preferencias", { method: "PUT", body: { [id]: nuevas[id] } });
      setEstado((e) => ({ ...e, preferencias: datos.preferencias }));
    } catch (err) {
      setEstado((e) => ({ ...e, preferencias: anterior }));
      setAviso(err.message);
    }
  }

  async function probar() {
    setAviso("");
    try {
      await apiRequest("/push/prueba", { method: "POST" });
      setAviso("Te mandamos una notificación de prueba.");
    } catch (err) {
      setAviso(err.message);
    }
  }

  let contenido;
  if (!estado) {
    contenido = <FilaFija icono="bell" titulo="Notificaciones en este dispositivo" detalle="Cargando…" />;
  } else if (!estado.activo) {
    contenido = <FilaFija icono="bell" titulo="Notificaciones en este dispositivo" detalle="Todavía no están activadas en el servidor." />;
  } else if (soporte === "iphone-instalar") {
    contenido = (
      <FilaFija
        icono="bell"
        titulo="Notificaciones en el iPhone"
        detalle="Primero agrega KollectA a tu pantalla de inicio (Safari → Compartir → Agregar a inicio), ábrela desde ahí y vuelve a esta pantalla."
      />
    );
  } else if (soporte === "no") {
    contenido = (
      <FilaFija
        icono="bell"
        titulo="Notificaciones en este dispositivo"
        detalle="Este navegador no puede recibir notificaciones push. En Android ábrela en Chrome; en iPhone, agrégala a tu pantalla de inicio."
      />
    );
  } else {
    contenido = (
      <>
        <Opcion
          icono="bell"
          titulo="Notificaciones en este dispositivo"
          detalle={
            permisoPush() === "denied"
              ? "Bloqueadas en el navegador: actívalas en sus ajustes"
              : aqui
                ? "Te llegan aunque KollectA esté cerrada"
                : "Recibe mensajes, likes y órdenes al instante"
          }
          onClick={ocupado ? undefined : alternar}
          presionado={aqui}
          derecha={<Interruptor encendido={aqui} />}
        />
        {aqui &&
          CATEGORIAS_PUSH.map((c) => (
            <Opcion
              key={c.id}
              icono={c.id === "mensajes" ? "chat" : c.id === "interacciones" ? "heart" : c.id === "social" ? "users" : c.id === "ordenes" ? "package" : "shield"}
              titulo={c.nombre}
              detalle={c.detalle}
              onClick={() => cambiarCategoria(c.id)}
              presionado={estado.preferencias?.[c.id] !== false}
              derecha={<Interruptor encendido={estado.preferencias?.[c.id] !== false} />}
            />
          ))}
        {aqui && <Opcion icono="send" titulo="Enviar notificación de prueba" onClick={probar} />}
      </>
    );
  }

  return (
    <section className="settings-section" aria-labelledby="ajustes-push">
      <h3 id="ajustes-push">Notificaciones</h3>
      {contenido}
      {aviso && (
        <p className="settings-aviso" role="status">
          {aviso}
        </p>
      )}
    </section>
  );
}

// Fila de la lista de ajustes: puede ser un enlace o un botón.
function Opcion({ icono, titulo, detalle, to, state, onClick, derecha, presionado, peligro = false }) {
  const contenido = (
    <>
      <span className="settings-ic">
        <Icon name={icono} size={18} />
      </span>
      <span className="settings-text">
        <span className="settings-title">{titulo}</span>
        {detalle && <span className="settings-detail">{detalle}</span>}
      </span>
      {derecha ?? (to && <span className="settings-chevron"><Icon name="chevronRight" size={16} /></span>)}
    </>
  );

  const clase = `settings-row ${peligro ? "danger" : ""}`;

  return to ? (
    <Link className={clase} to={to} state={state}>
      {contenido}
    </Link>
  ) : (
    <button type="button" className={clase} onClick={onClick} aria-pressed={presionado}>
      {contenido}
    </button>
  );
}

// Ajustes de la cuenta (estilo Instagram). Se llega desde el engrane del perfil
// o desde el menú lateral en computadora.
export default function SettingsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sonidoActivo, alternarSonido] = useSonidoActivo();
  const { puedeInstalar, instruccionesIphone, instalar } = useInstalarApp();

  function cerrarSesion() {
    logout();
    navigate("/login");
  }

  return (
    <main className="page settings-page">
      <Link to="/perfil" className="settings-user">
        <UserAvatar user={user} size={52} fontSize={17} />
        <span className="settings-text">
          <span className="settings-title">
            {user?.nombre || user?.username} <RoleBadge rol={user?.rol} />
          </span>
          <span className="settings-detail">@{user?.username} · Ver mi perfil</span>
        </span>
        <span className="settings-chevron"><Icon name="chevronRight" size={16} /></span>
      </Link>

      <section className="settings-section" aria-labelledby="ajustes-cuenta">
        <h3 id="ajustes-cuenta">Tu cuenta</h3>
        <Opcion icono="user" titulo="Mi avatar y stickers" detalle="Arma tu avatar y crea stickers con él" to="/avatar" />
        <Opcion icono="pencil" titulo="Editar perfil" detalle="Nombre, foto, descripción y grupos" to="/perfil" state={{ editar: true }} />
        <Opcion icono="folder" titulo="Mi colección" to="/coleccion" />
        <Opcion icono="package" titulo="Mis órdenes" detalle="Compras, ventas e intercambios" to="/ordenes" />
        <Opcion icono="bell" titulo="Notificaciones" to="/notificaciones" />
      </section>

      <NotificacionesPush />

      <section className="settings-section" aria-labelledby="ajustes-preferencias">
        <h3 id="ajustes-preferencias">Preferencias</h3>
        <Opcion
          icono="disc"
          titulo="Sonido en la colección"
          detalle="Un sonido corto al pasar el cursor por tus piezas"
          onClick={alternarSonido}
          presionado={sonidoActivo}
          derecha={<Interruptor encendido={sonidoActivo} />}
        />
        {puedeInstalar && (
          <Opcion icono="download" titulo="Instalar app" detalle="Agrega KollectA a tu pantalla de inicio" onClick={instalar} />
        )}
        {!puedeInstalar && instruccionesIphone && (
          <div className="settings-row static">
            <span className="settings-ic">
              <Icon name="download" size={18} />
            </span>
            <span className="settings-text">
              <span className="settings-title">Instalar app</span>
              <span className="settings-detail">En Safari toca Compartir → Agregar a inicio</span>
            </span>
          </div>
        )}
      </section>

      <section className="settings-section" aria-labelledby="ajustes-diversion">
        <h3 id="ajustes-diversion">Diversión</h3>
        <Opcion icono="frame" titulo="Galería 3D" detalle="Recorre y decora tu colección en 3D" to="/galeria" />
        <Opcion icono="klip" titulo="Klips" detalle="Mira y sube videos cortos" to="/klips" />
        <Opcion icono="target" titulo="Tareas" detalle="Completa tareas y gana sobres de estampitas" to="/tareas" />
        <Opcion icono="card" titulo="Álbum de estampitas" to="/estampitas" />
        <Opcion icono="gamepad" titulo="Minijuegos" detalle="Lightstick Snake, K-Style Boutique y Memorama" to="/juegos" />
      </section>

      <section className="settings-section" aria-labelledby="ajustes-mas">
        <h3 id="ajustes-mas">Más</h3>
        <Opcion icono="chart" titulo="Reportes" detalle="Estadísticas según tu rol" to="/reportes" />
        {esModerador(user) && <Opcion icono="shield" titulo="Moderación" to="/moderacion" />}
      </section>

      <section className="settings-section" aria-label="Sesión">
        <Opcion icono="power" titulo="Cerrar sesión" onClick={cerrarSesion} peligro />
      </section>
    </main>
  );
}

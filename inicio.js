import { cliente, iniciarGoogle, leerRuta, recuperarIntencion, reemplazarRuta, usuarioActual } from "./sesion.js";
import { elemento, boton, enlace, estado, navegacion } from "./interfaz.js";
import { grupo } from "./eventos.js";

const app = document.querySelector("#app");
let ruta, invitacion;
let bd, usuario;
let vista = 0;
let saliendo = false;

function mostrar(titulo, ...contenido) {
  document.title = titulo + " · Vendedores · PassFlow";
  const encabezado = elemento("h1", "", titulo);
  encabezado.tabIndex = -1;
  app.replaceChildren(encabezado, ...contenido);
  encabezado.focus({ preventScroll: true });
  app.parentElement.scrollTop = 0;
}

function accion(texto, ejecutar, aviso, clase) {
  const control = boton(texto, async () => {
    control.disabled = true;
    aviso.textContent = "Un momento…";
    try {
      await ejecutar();
    } catch {
      aviso.textContent = "No se pudo completar la acción. Volvé a intentarlo.";
    } finally {
      control.disabled = false;
    }
  }, clase);
  return control;
}

function ingresar(error) {
  const aviso = estado(error || "", Boolean(error));
  mostrar("Vendé entradas con PassFlow",
    elemento("div", "panel acceso",
      elemento("p", "", invitacion ? "Iniciá sesión para revisar tu invitación." :
        "Consultá tus eventos, compartí tus enlaces de venta y seguí tu rendimiento."),
      accion("Ingresar con Google", () => iniciarGoogle(bd.auth, ruta, invitacion), aviso),
      aviso));
}

async function salir(cambiar) {
  saliendo = true;
  ++vista;
  navegacion(ruta, null);
  app.replaceChildren(estado("Cerrando sesión…"));
  try {
    const { error } = await bd.auth.signOut({ scope: "local" });
    // El SDK borra la sesión de este dispositivo antes de revocar el token
    // en Auth. Un fallo remoto no debe dejar datos privados en pantalla.
    if (error && (await bd.auth.getSession()).data?.session) throw error;
    usuario = null;
    if (!cambiar) {
      invitacion = null;
      ruta = "eventos";
      reemplazarRuta(ruta);
    }
    if (error) return ingresar("Cerraste la sesión en este dispositivo. No pudimos confirmar el cierre en el servidor.");
    await renderizar();
  } catch {
    mostrar("No pudimos confirmar el cierre de sesión",
      estado("Revisá la conexión y volvé a intentarlo.", true),
      boton("Reintentar", () => salir(cambiar)));
    return;
  } finally {
    saliendo = false;
  }
  if (cambiar) {
    try {
      await iniciarGoogle(bd.auth, ruta, invitacion);
    } catch {
      ingresar("No se pudo cambiar de cuenta. Volvé a intentarlo.");
    }
  }
}

function cuenta() {
  const aviso = estado("");
  mostrar("Cuenta", elemento("div", "panel unico",
    elemento("p", "suave", "Sesión iniciada con Google"),
    elemento("strong", "", usuario.email),
    enlace("Vincular otro código", "#/vincular", "primario"),
    accion("Cerrar sesión", () => salir(false), aviso, "secundario"), aviso));
}

function pedirCodigo(mensaje = "", sinPerfiles = false) {
  invitacion = null;
  const campo = elemento("input");
  campo.id = "codigo";
  campo.autocomplete = "off";
  campo.autocapitalize = "none";
  campo.spellcheck = false;
  campo.required = true;
  campo.maxLength = 80;
  const etiqueta = elemento("label", "", "Código de vinculación");
  etiqueta.htmlFor = campo.id;
  const enviar = boton("Revisar código");
  enviar.type = "submit";
  const formulario = elemento("form", "panel",
    elemento("p", "", "Ingresá el código que te compartió el organizador"),
    mensaje ? estado(mensaje, true) : null, etiqueta, campo, enviar,
    sinPerfiles ? null : enlace("Ver mis eventos", "#/eventos", "secundario"));
  formulario.addEventListener("submit", e => {
    e.preventDefault();
    invitacion = campo.value.trim();
    void renderizar();
  });
  mostrar("Vincular código", formulario);
}

async function vincular(codigo, confirmar, version) {
  const errores = {
    invalido: "El código no es válido o ya venció. Pedile uno nuevo al organizador.",
    limite: "Hubo demasiados intentos. Esperá unos minutos antes de volver a probar.",
    duplicado: "Ya tenés un perfil con ese organizador. Consultalo antes de vincular otro."
  };
  if (!/^[0-9a-f]{32}$/i.test(codigo)) return pedirCodigo(errores.invalido);
  // Volver a verificar la identidad antes de asociar una invitación en otra pestaña.
  if (confirmar && (await usuarioActual(bd.auth))?.id !== usuario?.id) {
    location.reload();
    return;
  }
  if (version !== vista) return;
  const { data, error } = await bd.rpc("vendedores_vincular", {
    p_codigo: codigo.toLowerCase(), p_confirmar: confirmar
  });
  if (version !== vista) return;
  if (error || !data) throw new Error("Error de vinculación.");
  if (!data.ok) return pedirCodigo(errores[data.error] || errores.invalido);
  if (confirmar) {
    invitacion = null;
    ruta = "eventos";
    reemplazarRuta(ruta);
    return renderizar();
  }
  const aviso = estado("");
  const otro = boton("Ingresar otro código", () => pedirCodigo(), "secundario");
  const cambiar = accion("Cambiar de cuenta", () => salir(true), aviso, "secundario");
  const aceptar = accion("Vincular mi cuenta", async () => {
    cambiar.disabled = otro.disabled = true;
    try {
      await vincular(codigo, true, version);
    } finally {
      cambiar.disabled = otro.disabled = false;
    }
  }, aviso);
  mostrar("Revisá tu invitación", elemento("div", "panel unico",
    elemento("h2", "", data.organizador),
    elemento("p", "", "Vas a vincular el perfil ", elemento("strong", "", data.nombre),
      " con la cuenta ", elemento("strong", "", usuario.email), "."),
    aceptar, cambiar, otro, aviso));
}

async function renderizar() {
  const version = ++vista;
  navegacion(ruta, usuario);
  if (!usuario) return ingresar();
  if (ruta === "cuenta") return cuenta();
  if (ruta === "vincular" && !invitacion) return pedirCodigo();
  app.replaceChildren(estado("Cargando…"));
  try {
    if (ruta === "vincular") return await vincular(invitacion, false, version);

    const { data, error } = await bd.rpc("vendedores_portal");
    if (version !== vista) return;
    if (error || !Array.isArray(data?.perfiles)) throw new Error("Error de lectura.");
    if (!data.perfiles.length) {
      ruta = "vincular";
      reemplazarRuta(ruta);
      navegacion(ruta, usuario);
      return pedirCodigo("", true);
    }
    const rendimiento = ruta === "rendimiento";
    const subtitulo = rendimiento ?
      "Todo el período · ARS. Las ventas y comisiones netas incluyen devoluciones y contracargos." :
      "Compartí tus enlaces personales para que se registren tus ventas.";
    mostrar(rendimiento ? "Rendimiento" : "Tus eventos",
      elemento("p", "suave", subtitulo), ...data.perfiles.map(p => grupo(p, rendimiento)));
  } catch {
    if (version === vista) mostrar("No pudimos cargar los datos",
      estado("Revisá tu conexión y volvé a intentarlo.", true),
      boton("Reintentar", () => renderizar()));
  }
}

async function iniciar() {
  const inicio = leerRuta();
  ({ ruta, invitacion } = inicio);
  const intencion = recuperarIntencion();
  if ((inicio.code || inicio.error) && intencion) {
    ({ ruta, invitacion } = intencion);
    reemplazarRuta(ruta);
  }
  bd = await cliente();
  if (inicio.code) {
    const opciones = inicio.flowId ? { flowId: inicio.flowId } : undefined;
    const { error } = await bd.auth.exchangeCodeForSession(inicio.code, opciones);
    if (error) inicio.error = true;
  }
  usuario = await usuarioActual(bd.auth);
  bd.auth.onAuthStateChange((evento, sesion) => {
    if (saliendo || evento === "INITIAL_SESSION") return;
    if (sesion?.user?.id !== usuario?.id) {
      ++vista;
      app.replaceChildren();
      location.reload();
    }
  });
  window.addEventListener("hashchange", () => {
    if (saliendo) return;
    ({ ruta, invitacion } = leerRuta());
    void renderizar();
  });
  window.addEventListener("pageshow", e => {
    if (e.persisted) location.reload();
  });
  // Una vuelta al portal refleja asignaciones, suspensiones y cambios de titularidad.
  document.addEventListener("visibilitychange", () => {
    if (!saliendo && !document.hidden && usuario && ["eventos", "rendimiento"].includes(ruta)) void renderizar();
  });
  if (inicio.error && !usuario) return ingresar("No se pudo iniciar sesión. Volvé a intentarlo.");
  await renderizar();
}

iniciar().catch(() => {
  mostrar("No pudimos iniciar el portal", estado("Verificá la conexión y el acceso a tu sesión.", true),
    boton("Reintentar", () => location.reload()));
});

import { config } from "./config.js";

const claveIntencion = "passflow.vendedores.intencion";
const rutas = new Set(["eventos", "rendimiento", "cuenta", "vincular"]);

// No enviar el código de invitación a Google, a Auth ni al servidor de archivos.
export function leerRuta() {
  const url = new URL(location.href);
  const [, destino, invitacion] = /^#\/([^/]+)(?:\/(.*))?$/.exec(url.hash) ?? [];
  const ruta = rutas.has(destino) ? destino : "eventos";
  const code = url.searchParams.get("code");
  const flowId = url.searchParams.get("sb_flow_id");
  const error = url.searchParams.has("error") || url.hash.startsWith("#error=");
  reemplazarRuta(ruta);
  return { ruta, invitacion: ruta === "vincular" ? invitacion : null, code, flowId, error };
}

export function reemplazarRuta(ruta) {
  history.replaceState(null, "", location.pathname + "#/" + ruta);
}

export function recuperarIntencion() {
  try {
    const valor = sessionStorage.getItem(claveIntencion);
    sessionStorage.removeItem(claveIntencion);
    const intencion = JSON.parse(valor);
    if (intencion && rutas.has(intencion.ruta) && intencion.hasta > Date.now()) {
      return intencion;
    }
  } catch {
    // Una intención dañada no impide iniciar sesión ni usar un código manual.
  }
}

export async function iniciarGoogle(auth, ruta, invitacion) {
  sessionStorage.setItem(claveIntencion, JSON.stringify({
    ruta, invitacion: /^[0-9a-f]{32}$/i.test(invitacion) ? invitacion : null,
    hasta: Date.now() + 20 * 60 * 1000
  }));
  try {
    const { data, error } = await auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: new URL("./", location.href).href,
        queryParams: { prompt: "select_account" }
      }
    });
    if (error || !data?.url) throw new Error("No se pudo iniciar sesión.");
  } catch (error) {
    sessionStorage.removeItem(claveIntencion);
    throw error;
  }
}

export async function cliente() {
  // Mismo SDK que en las pruebas del navegador. Se carga una vez limpia la URL.
  await new Promise((resolve, reject) => {
    const sdk = document.createElement("script");
    sdk.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js";
    sdk.integrity = "sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV";
    sdk.crossOrigin = "anonymous";
    sdk.onload = resolve;
    sdk.onerror = reject;
    document.head.append(sdk);
  });
  return window.supabase.createClient(config.url, config.clave, {
    auth: {
      storageKey: "passflow-vendedores-auth",
      persistSession: true,
      flowType: "pkce",
      detectSessionInUrl: false
    }
  });
}

export async function usuarioActual(auth) {
  const { data, error } = await auth.getSession();
  if (error) throw error;
  if (!data.session) return null;
  const respuesta = await auth.getUser();
  if (respuesta.error) throw respuesta.error;
  return respuesta.data.user;
}

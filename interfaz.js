// El texto de las RPC, incluso los nombres de eventos, siempre se inserta como texto.
export function elemento(tag, clase, ...contenido) {
  const nodo = document.createElement(tag);
  if (clase) nodo.className = clase;
  nodo.append(...contenido.filter(item => item != null));
  return nodo;
}

export function boton(texto, accion, clase = "primario") {
  const control = elemento("button", clase, texto);
  control.type = "button";
  if (accion) control.addEventListener("click", accion);
  return control;
}

export function enlace(texto, href, clase) {
  const control = elemento("a", clase, texto);
  control.href = href;
  return control;
}

export function estado(texto, error = false) {
  const nodo = elemento("p", error ? "alerta" : "aviso", texto);
  nodo.setAttribute("role", error ? "alert" : "status");
  return nodo;
}

export function icono(nombre) {
  const lineas = {
    eventos: "M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Z M15 6v2m0 3v2m0 3v2",
    rendimiento: "M4 19V5m0 14h16M9 15v-4m5 4V6m5 9V9",
    cuenta: "M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0M5 21v-1a7 6 0 1 1 14 0v1",
    compartir: "M12 15V3m-5 5 5-5 5 5M5 12H4v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8h-1"
  };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const trazo = document.createElementNS(svg.namespaceURI, "path");
  trazo.setAttribute("d", lineas[nombre]);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.append(trazo);
  return svg;
}

export function navegacion(ruta, usuario) {
  const nav = document.querySelector("nav");
  nav.hidden = !usuario;
  nav.replaceChildren();
  if (!usuario) return;
  for (const [clave, texto] of Object.entries({
    eventos: "Eventos", rendimiento: "Rendimiento", cuenta: "Cuenta"
  })) {
    const control = enlace(texto, "#/" + clave);
    control.prepend(icono(clave));
    if (ruta === clave) control.setAttribute("aria-current", "page");
    nav.append(control);
  }
}

export function fecha(valor) {
  if (!valor) return "Fecha sin definir";
  // Las fechas de liquidaciones indican un día calendario, no un instante UTC.
  if (/^\d{4}-\d\d-\d\d$/.test(valor)) return valor.split("-").reverse().join("/");
  return new Date(valor).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" });
}

export function centavos(pesos) {
  const [entero, fraccion = ""] = String(pesos ?? 0).split(".");
  return BigInt(entero + fraccion.padEnd(2, "0"));
}

export function moneda(valor) {
  const cent = typeof valor === "bigint" ? valor : centavos(valor);
  const abs = cent < 0n ? -cent : cent;
  return (cent < 0n ? "−" : "") + "$" + (abs / 100n).toLocaleString("es-AR") +
    "," + String(abs % 100n).padStart(2, "0");
}

export function acuerdo(tipo, valor) {
  if (tipo === "fija") return moneda(valor) + " por entrada";
  if (tipo === "porcentaje") return String(valor).replace(".", ",") + "% del importe de entradas";
  return "Comisión no configurada";
}

export function condiciones({ tipo, valor }) {
  if (tipo === "ninguna") return elemento("p", "suave", acuerdo(tipo));
  // Ejemplo con una base redonda para que no cambie por la regla de redondeo.
  const ejemplo = tipo === "fija"
    ? "Por 3 entradas te corresponden " + moneda(3n * centavos(valor)) + "."
    : "Por 3 entradas de $10.000 te corresponden " + moneda(300n * centavos(valor)) + ".";
  return elemento("details", "condiciones",
    elemento("summary", "", "Comisión actual · " + acuerdo(tipo, valor)),
    elemento("p", "suave", "Ejemplo. " + ejemplo + " Los cambios solo afectan a las nuevas órdenes."));
}

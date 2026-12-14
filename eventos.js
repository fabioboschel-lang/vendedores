import { elemento, icono, fecha, moneda, acuerdo, condiciones, centavos } from "./interfaz.js";
import { compartir } from "./compartir.js";

function indicador(titulo, valor) {
  return elemento("div", "dato", elemento("dt", "", titulo), elemento("dd", "", valor));
}

function portada(evento) {
  const fondo = elemento("div", "foto", icono("eventos"));
  if (/^https:\/\//i.test(evento.imagen)) {
    const foto = elemento("img");
    foto.alt = "";
    foto.loading = "lazy";
    foto.referrerPolicy = "no-referrer";
    foto.onerror = () => foto.remove();
    foto.src = evento.imagen;
    fondo.append(foto);
  }
  return fondo;
}

function historial(movimientos) {
  if (!movimientos.length) return null;
  const tipos = { venta: "Venta", devolucion: "Devolución", contracargo: "Contracargo" };
  const lista = elemento("ul", "movimientos");
  for (const m of movimientos) {
    const comision = m.comision == null ? "Comisión no configurada" :
      "Comisión " + moneda(m.comision) + " · " + acuerdo(m.comision_tipo, m.comision_valor);
    lista.append(elemento("li", "",
      elemento("strong", "", tipos[m.tipo] + " · " + moneda(m.importe)),
      elemento("p", "suave", fecha(m.fecha) + " · Entradas " + m.cantidad),
      elemento("p", "suave", comision)));
  }
  return elemento("details", "historial", elemento("summary", "", "Ver movimientos"), lista);
}

function tarjeta(evento, perfil, rendimiento) {
  const habilitado = evento.asignado && perfil.activo && evento.estado === "Disponible" && evento.token;
  const estado = !evento.asignado ? "Sin asignación" :
    evento.estado === "Disponible" && !habilitado ? "Enlace inactivo" : evento.estado;
  const titulo = elemento("div", "titulo-evento",
    elemento("h3", "", evento.nombre || "Evento sin nombre"),
    elemento("p", "suave", fecha(evento.fecha)),
    elemento("span", habilitado ? "etiqueta abierto" : "etiqueta", estado));
  const datos = elemento("dl", "datos", indicador("Entradas confirmadas", evento.entradas));
  if (rendimiento) {
    datos.append(indicador("Ventas brutas", moneda(evento.bruto)),
      indicador("Reversiones", moneda(evento.devuelto)),
      indicador("Ventas netas", moneda(evento.importe)));
  }
  if (evento.comision != null || evento.tipo !== "ninguna") {
    datos.append(indicador("Comisión generada", moneda(evento.comision ?? 0)));
  }
  const articulo = elemento("article", "panel",
    elemento("div", "cabecera-evento", rendimiento ? null : portada(evento), titulo),
    datos, condiciones(evento));
  if (rendimiento) {
    const detalles = historial(perfil.movimientos.filter(m => m.evento_id === evento.id));
    if (detalles) articulo.append(detalles);
  } else if (habilitado) {
    articulo.append(compartir(evento));
  }
  return articulo;
}

function resumen(perfil) {
  const generada = perfil.periodos.reduce((total, p) => total + centavos(p.generada), 0n);
  const pagada = perfil.periodos.reduce((total, p) => total + centavos(p.pagada), 0n);
  const diferencia = generada - pagada;
  const configurada = perfil.tipo !== "ninguna" || perfil.pagos.length ||
    perfil.eventos.some(e => e.comision != null || e.tipo !== "ninguna");
  const panel = elemento("article", "panel resumen", elemento("h3", "", "Comisiones"));
  if (!configurada) {
    panel.append(elemento("p", "suave", "Comisión no configurada"));
    return panel;
  }
  const datos = elemento("dl", "datos",
    indicador("Comisiones generadas", moneda(generada)),
    indicador("Pagadas (registradas)", moneda(pagada)),
    indicador("Pendientes", moneda(diferencia < 0n ? 0n : diferencia)));
  if (diferencia < 0n) datos.append(indicador("A favor del organizador", moneda(-diferencia)));
  panel.append(datos, elemento("p", "suave",
    "El organizador registra los pagos que hace por fuera de PassFlow. PassFlow no transfiere dinero."));
  if (perfil.pagos.length) {
    const lista = elemento("ul", "movimientos");
    for (const p of perfil.pagos) {
      lista.append(elemento("li", "", elemento("strong", "",
        (p.reversa_de ? "Corrección" : "Pago registrado") + " · " + moneda(p.importe)),
        elemento("p", "suave", fecha(p.fecha))));
    }
    panel.append(elemento("details", "historial", elemento("summary", "", "Ver pagos registrados"), lista));
  }
  return panel;
}

export function grupo(perfil, rendimiento) {
  const seccion = elemento("section", "grupo",
    elemento("div", "identidad",
      elemento("h2", "", perfil.organizador),
      elemento("p", "suave", "Tu perfil · " + perfil.nombre)));
  if (!perfil.activo) {
    seccion.append(elemento("p", "alerta", "Perfil suspendido. Consultá con tu organizador para volver a vender."));
  }
  if (rendimiento) seccion.append(resumen(perfil));
  const eventos = perfil.eventos.filter(e => e.asignado || rendimiento);
  if (!eventos.length) seccion.append(elemento("div", "panel",
    elemento("h3", "", "Todavía no tenés eventos"),
    elemento("p", "suave", "Van a aparecer acá cuando el organizador te los asigne."),
    perfil.tipo !== "ninguna" ? condiciones(perfil) : null));
  for (const evento of eventos) seccion.append(tarjeta(evento, perfil, rendimiento));
  return seccion;
}

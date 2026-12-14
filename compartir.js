import { config } from "./config.js";
import { elemento, boton, enlace, estado, icono } from "./interfaz.js";

export function compartir(evento) {
  const url = new URL(config.ventas);
  url.hash = /^[A-Za-z0-9]{7}$/.test(evento.token)
    ? "/v/" + evento.token
    : "/evento/" + encodeURIComponent(evento.id) + "?v=" + encodeURIComponent(evento.token);
  const texto = "Conseguí tus entradas para " + evento.nombre;
  const aviso = estado("");
  const copiar = boton("Copiar enlace", async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      aviso.textContent = "Enlace copiado.";
    } catch {
      const campo = elemento("input");
      campo.value = url.href;
      campo.readOnly = true;
      campo.setAttribute("aria-label", "Enlace de venta");
      aviso.replaceChildren("Copiá el enlace seleccionado.", campo);
      campo.select();
    }
  }, "secundario");
  const whatsapp = enlace("WhatsApp",
    "https://wa.me/?text=" + encodeURIComponent(texto + " " + url.href), "secundario");
  whatsapp.target = "_blank";
  whatsapp.rel = "noopener noreferrer";
  const opciones = elemento("div", "acciones", copiar, whatsapp);
  if (navigator.share) {
    opciones.append(boton("Otras apps", async () => {
      try {
        await navigator.share({ title: evento.nombre, text: texto, url: url.href });
      } catch (error) {
        if (error.name !== "AbortError") aviso.textContent = "Podés copiar el enlace o usar WhatsApp.";
      }
    }, "secundario"));
  }
  return elemento("details", "compartir",
    elemento("summary", "primario", icono("compartir"), "Compartir mi enlace de venta"),
    opciones, aviso);
}

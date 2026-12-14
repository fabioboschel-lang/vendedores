// Tráfico completamente interceptado. Se usa el SDK real y no se contacta WELINK.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { createHash } = require("node:crypto");
const { join } = require("node:path");

let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
});
after(async () => { await browser?.close(); });

const raiz = join(__dirname, "..");
const base = "http://127.0.0.1:4173/";
const api = "http://127.0.0.1:54321";
const cabeceras = { "access-control-allow-origin": "*" };
const codigo = "1ade".repeat(8);
const usuario = { id: "16fe47c9-b68c-492c-92e0-d017329ba800", email: "prueba@example.test" };
const evento = {
  id: 52, nombre: "Sábado de prueba", imagen: null, asignado: true,
  fecha: "2030-09-06T05:00:00Z", estado: "Disponible", token: "c".repeat(48),
  tipo: "porcentaje", valor: 10, entradas: 3, importe: 30000, comision: 3000,
  bruto: 30000, devuelto: 0, ventas: 1
};
const perfil = {
  id: "test", nombre: "Ada", organizador: "Local de prueba", tipo: "porcentaje", valor: 10,
  activo: true, vinculado: true, eventos: [evento],
  movimientos: [{
    evento_id: 52, fecha: "2030-08-08T18:10:00Z", tipo: "venta", cantidad: 3,
    importe: 30000, comision: 3000, comision_tipo: "porcentaje", comision_valor: 10
  }],
  pagos: [{ fecha: "2030-08-10", importe: 500, reversa_de: null }],
  periodos: [{ generada: 3000, pagada: 500 }]
};

async function portal(t, hash = "") {
  const page = await browser.newPage({ viewport: { width: 390, height: 740 }, serviceWorkers: "block" });
  page.setDefaultTimeout(4000);
  const errores = [];
  const estado = { intentos: [], perfiles: [], oauth: [], secret: null };
  t.after(async () => {
    await page.close();
    assert.deepEqual(errores, []);
  });
  page.on("pageerror", e => errores.push(e.message));
  page.on("console", m => {
    if (m.text().includes(codigo)) errores.push("Se registró el código en consola");
  });
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.search.includes(codigo) || req.headers().referer?.includes(codigo)) errores.push("Fuga del código");
    if (url.href.startsWith(base) && /^\/(?:\w+\.(?:js|css|html))?$/.test(url.pathname)) {
      return route.fulfill({ path: join(raiz, url.pathname === "/" ? "index.html" : url.pathname) });
    }
    if (url.hostname === "cdn.jsdelivr.net") {
      return route.fulfill({ path: join(raiz, "node_modules/@supabase/supabase-js/dist/umd/supabase.js"),
        headers: cabeceras, contentType: "text/javascript" });
    }
    if (url.origin !== api) {
      errores.push("Destino inesperado " + url.origin);
      return route.abort();
    }
    const responder = (json, status = 200) => route.fulfill({ headers: cabeceras, status, json });
    if (url.pathname === "/auth/v1/authorize") {
      estado.oauth.push(url);
      const destino = new URL(url.searchParams.get("redirect_to"));
      destino.searchParams.set("code", "respuesta-google");
      return route.fulfill({ contentType: "text/html", body: "<script>location.replace(" +
        JSON.stringify(destino.href) + ")</script>" });
    }
    if (url.pathname === "/auth/v1/token") {
      const cuerpo = req.postDataJSON();
      estado.secret = cuerpo.code_verifier;
      if (cuerpo.auth_code !== "respuesta-google" || estado.errorAuth) return responder({ error: "invalid" }, 400);
      return responder({ user: usuario, access_token: "access", token_type: "bearer", expires_in: 3600, refresh_token: "refresh" });
    }
    if (url.pathname === "/auth/v1/user") return responder(usuario);
    if (url.pathname === "/auth/v1/logout") return responder({}, estado.errorCierre ? 400 : 200);
    if (req.headers().authorization !== "Bearer access") errores.push("RPC sin sesión");
    if (url.pathname === "/rest/v1/rpc/vendedores_vincular") {
      const datos = req.postDataJSON();
      estado.intentos.push(datos);
      if (estado.errorCodigo) return responder({ ok: false, error: estado.errorCodigo });
      if (datos.p_confirmar) estado.perfiles = [perfil];
      return responder({ ok: true, nombre: perfil.nombre, organizador: perfil.organizador });
    }
    if (url.pathname === "/rest/v1/rpc/vendedores_portal") {
      if (estado.errorLectura) return responder({ message: "Error interno" }, 403);
      return responder({ perfiles: estado.perfiles });
    }
    errores.push("Ruta inesperada " + url.pathname);
    return route.abort();
  });
  await page.goto(base + hash);
  return { page, estado };
}

async function pulsar(page, nombre, role = "button") {
  await page.getByRole(role, { name: nombre, exact: true }).click();
}

async function verificarAnchos(page) {
  for (const width of [320, 360, 390, 768, 1240]) {
    await page.setViewportSize({ width, height: 660 });
    const cabe = await page.evaluate(() => {
      const nav = document.querySelector("nav");
      const limite = nav.hidden ? innerHeight : nav.getBoundingClientRect().top;
      const contenido = document.querySelector(".contenido");
      contenido.scrollTop = contenido.scrollHeight;
      const controles = Array.from(document.querySelectorAll("a, summary, button, input")).filter(n => n.offsetHeight);
      return contenido.scrollWidth <= innerWidth && document.documentElement.scrollWidth <= innerWidth &&
        document.querySelector("main").getBoundingClientRect().bottom <= limite &&
        controles.every(n => n.offsetHeight >= 44 && n.getBoundingClientRect().right <= innerWidth);
    });
    if (process.env.VERIFICAR && [320, 390, 768].includes(width)) {
      await page.evaluate(() => document.querySelector(".contenido").scrollTop = 0);
      await page.screenshot({path:"/tmp/vportal-" + width + "-" + (await page.locator("h1").innerText()).split(" ")[0] + ".png",fullPage:true});
    }
    assert.ok(cabe, "Ancho " + width);
  }
}

test("Invitación en fragmento, OAuth PKCE, confirmación, enlace y cierre de sesión", async t => {
  const { page, estado } = await portal(t, "#/vincular/" + codigo);
  await page.getByText("Ingresar con Google").waitFor();
  await verificarAnchos(page);
  assert.ok(!page.url().includes(codigo));
  await pulsar(page, "Ingresar con Google");
  await page.getByText("Revisá tu invitación").waitFor();
  const { searchParams } = estado.oauth[0];
  assert.equal(searchParams.get("provider"), "google");
  assert.equal(searchParams.get("code_challenge"), createHash("sha256").update(estado.secret).digest("base64url"));
  assert.ok(!searchParams.get("redirect_to").includes("#"));
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.equal(await page.evaluate(c => JSON.stringify(localStorage).includes(c), codigo), false);
  assert.deepEqual(estado.intentos, [{ p_codigo: codigo, p_confirmar: false }]);
  await page.getByText(perfil.organizador).waitFor();
  await page.getByText(usuario.email).waitFor();
  await verificarAnchos(page);
  await pulsar(page, "Vincular mi cuenta");
  await page.getByText("Tus eventos").waitFor();
  assert.deepEqual(estado.intentos[1], { p_codigo: codigo, p_confirmar: true });
  await page.getByText("Compartir mi enlace de venta").click();
  const whatsapp = new URL(await page.getByRole("link", { name: "WhatsApp" }).getAttribute("href"));
  assert.ok(whatsapp.searchParams.get("text").endsWith("http://127.0.0.1:4174/#/evento/52?v=" + evento.token));
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await pulsar(page, "Copiar enlace");
  assert.ok((await page.getByLabel("Enlace de venta").inputValue()).endsWith(evento.token));
  await verificarAnchos(page);
  await pulsar(page, "Cuenta", "link");
  await pulsar(page, "Cerrar sesión");
  await page.getByText("Ingresar con Google").waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("passflow-vendedores-auth")), null);
});

test("Código manual, errores recuperables, teclado y cambio de cuenta", async t => {
  const { page, estado } = await portal(t);
  await pulsar(page, "Ingresar con Google");
  await page.getByText("Ingresá el código que te compartió el organizador").waitFor();
  const campo = page.getByLabel("Código de vinculación");
  await campo.fill("inválido");
  await campo.press("Enter");
  await page.getByText(/ya venció/).waitFor();
  assert.equal(estado.intentos.length, 0);
  for (const [error, texto] of [["invalido", /ya venció/], ["limite", /demasiados/], ["duplicado", /Ya tenés/]]) {
    estado.errorCodigo = error;
    await campo.fill(codigo.toUpperCase());
    await pulsar(page, "Revisar código");
    await page.getByText(texto).waitFor();
  }
  estado.errorCodigo = null;
  await campo.fill(codigo);
  await pulsar(page, "Revisar código");
  await Promise.all([
    page.waitForResponse(r => r.url().startsWith(api + "/auth/v1/token")),
    pulsar(page, "Cambiar de cuenta")
  ]);
  await page.getByText("Revisá tu invitación").waitFor();
  assert.equal(estado.oauth.length, 2);
  assert.equal(estado.intentos.every(i => !i.p_confirmar), true);
  await pulsar(page, "Vincular mi cuenta");
  await page.getByText("Tus eventos").waitFor();
});

test("Organizadores independientes, vacíos, suspensiones, movimientos y devoluciones", async t => {
  const { page, estado } = await portal(t);
  const segundo = { ...perfil, nombre: "<img onerror=alert(1)>", organizador: "Otro local",
    activo: false, tipo: "ninguna", valor: null, eventos: [], movimientos: [], periodos: [], pagos: [] };
  estado.perfiles = [perfil, segundo];
  await pulsar(page, "Ingresar con Google");
  await page.getByText("Todavía no tenés eventos").waitFor();
  await page.getByText(/Perfil suspendido/).waitFor();
  assert.equal(await page.locator("section").count(), 2);
  assert.equal(await page.locator("img").count(), 0);
  assert.equal(await page.getByText("Compartir mi enlace de venta").count(), 1);
  await page.getByText(/Comisión actual/).click();
  await page.getByText(/3 entradas de \$10.000 te corresponden \$3.000,00/).waitFor();
  await verificarAnchos(page);
  await pulsar(page, "Rendimiento", "link");
  await page.getByText("Comisión no configurada").waitFor();
  await page.getByText("$2.500,00").waitFor();
  await page.getByText("Ver pagos registrados").click();
  await page.getByText(/Pago registrado · \$500,00/).waitFor();
  await page.getByText("Ver movimientos").click();
  await page.getByText("Venta · $30.000,00").waitFor();
  await verificarAnchos(page);
  estado.perfiles = [{ ...perfil, periodos: [{ generada: 0, pagada: 500 }],
    eventos: [{ ...evento, estado: "Finalizado", entradas: 0, devuelto: 30000, importe: 0, comision: 0 }] }];
  await page.reload();
  await page.getByText("A favor del organizador").waitFor();
  await pulsar(page, "Eventos", "link");
  await page.getByText("Finalizado").waitFor();
  assert.equal(await page.getByText("Compartir mi enlace de venta").count(), 0);
  estado.perfiles = [];
  await page.reload();
  await page.getByText("Ingresá el código que te compartió el organizador").waitFor();
  assert.equal(await page.getByText(perfil.organizador).count(), 0);
});

test("Login y lectura fallidos, reintento y sesión activa con invitación", async t => {
  const { page, estado } = await portal(t);
  estado.errorAuth = true;
  await pulsar(page, "Ingresar con Google");
  await page.getByText(/No se pudo iniciar sesión/).waitFor();
  estado.errorAuth = false;
  estado.errorLectura = true;
  await pulsar(page, "Ingresar con Google");
  await page.getByText(/No pudimos cargar/).waitFor();
  estado.errorLectura = false;
  estado.perfiles = [{ ...perfil, activo: false }];
  await pulsar(page, "Reintentar");
  await page.getByText("Tus eventos").waitFor();
  assert.equal(await page.getByText("Compartir mi enlace de venta").count(), 0);
  await page.goto(base + "#/vincular/" + codigo);
  await page.getByText("Revisá tu invitación").waitFor();
  assert.equal(estado.intentos.length, 1);
  assert.equal(estado.intentos[0].p_confirmar, false);
});

test("Comisión fija, copia, compartir nativo y actualización al volver al portal", async t => {
  const { page, estado } = await portal(t);
  const fija = { ...evento, tipo: "fija", valor: 10.05, comision: 30.15 };
  estado.perfiles = [{ ...perfil, eventos: [fija] }];
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: async datos => { window.enviado = datos; } });
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async url => { window.copiado = url; } } });
  });
  await pulsar(page, "Ingresar con Google");
  await page.getByText("Comisión actual · $10,05 por entrada").click();
  await page.getByText(/Por 3 entradas te corresponden \$30,15/).waitFor();
  await page.getByText("Compartir mi enlace de venta").click();
  await pulsar(page, "Copiar enlace");
  await page.getByText("Enlace copiado.").waitFor();
  await pulsar(page, "Otras apps");
  const esperado = "http://127.0.0.1:4174/#/evento/52?v=" + evento.token;
  assert.equal(await page.evaluate(() => window.enviado.url), esperado);
  assert.equal(await page.evaluate(() => window.copiado), esperado);
  estado.perfiles = [{ ...perfil, eventos: [{ ...evento, estado: "Sin entradas", token: null }] }];
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.getByText("Sin entradas").waitFor();
  assert.equal(await page.getByText("Compartir mi enlace de venta").count(), 0);
});

test("Cierre local con fallo de Auth elimina los datos visibles y la sesión", async t => {
  const { page, estado } = await portal(t);
  estado.perfiles = [perfil];
  estado.errorCierre = true;
  await pulsar(page, "Ingresar con Google");
  await page.getByText(perfil.organizador).waitFor();
  await pulsar(page, "Cuenta", "link");
  await pulsar(page, "Cerrar sesión");
  await page.getByText(/Cerraste la sesión en este dispositivo/).waitFor();
  assert.equal(await page.getByText(usuario.email).count(), 0);
  assert.equal(await page.getByRole("navigation").count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem("passflow-vendedores-auth")), null);
  await page.reload();
  await page.getByText("Ingresar con Google").waitFor();
});

test("No se acepta un enlace con sufijo ni se conserva una intención vencida", async t => {
  const { page, estado } = await portal(t, "#/vincular/" + codigo + "/otro");
  await pulsar(page, "Ingresar con Google");
  await page.getByLabel("Código de vinculación").waitFor();
  assert.equal(estado.intentos.length, 0);
  await page.evaluate(c => sessionStorage.setItem("passflow.vendedores.intencion",
    JSON.stringify({ ruta: "vincular", invitacion: c, hasta: Date.now() - 5000 })), codigo);
  await page.goto(base + "?error=access_denied");
  await page.getByLabel("Código de vinculación").waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.equal(estado.intentos.length, 0);
  await page.goto(base + "#/vincular/" + codigo + "/otro");
  await page.getByText(/ya venció/).waitFor();
  assert.ok(!page.url().includes(codigo));
  assert.equal(estado.intentos.length, 0);
});

# Vendedores de PassFlow

Portal estático independiente del organizador. Usa módulos JavaScript, Supabase Auth con Google y dos RPC de WELINK. No requiere compilación ni credenciales de Mercado Pago.

| Ruta | Función |
| --- | --- |
| `/` o `#/eventos` | Iniciar sesión y consultar los eventos agrupados por organizador. |
| `#/vincular` | Revisar un código manual y confirmar la cuenta. |
| `#/vincular/{codigo}` | Conservar la invitación al entrar por Google. |
| `#/rendimiento` | Ver entradas, importes en ARS, comisiones, reversiones y pagos externos. |
| `#/cuenta` | Vincular otro organizador o cerrar la sesión del dispositivo. |

## Pruebas aisladas

Usar Node.js 22 o posterior y npm. Desde la raíz del proyecto, con Chromium ya instalado en Linux, ejecutar

```sh
npm ci
CHROMIUM=/usr/bin/chromium npm test
```

Si se prefiere el navegador administrado por Playwright, ejecutar `npx playwright install chromium` y luego `npm test` sin la variable `CHROMIUM`. Las pruebas interceptan todas las solicitudes de las páginas y cargan el SDK real de Supabase desde la dependencia local. No hace falta una cuenta ni un servidor para correrlas.

`tests/portal.test.cjs` cubre el desafío y el retorno PKCE simulados, ingreso directo y por invitación, códigos inválidos, límites, cambio de cuenta, dos organizadores, suspensión, estados vacíos, reintentos, comisiones fijas y porcentuales, pagos externos, reversiones, portapapeles, WhatsApp, Web Share y cierre local aun si falla el servidor. Verifica teclado, ancho de documento y controles a 320, 360, 390, 768 y 1240 px. Las pruebas integradas con PostgreSQL están en `SOCIO.APP/pruebas automatizadas`.

## Desarrollo con servicios de prueba

1. Usar un Supabase de pruebas con el esquema base de WELINK. Aplicar en orden las migraciones `*_vendedores_*.sql` de `SOCIO.APP/supabase/migrations`. El esquema privado `ventas` queda fuera de los esquemas expuestos de PostgREST. Configurar también los dos sitios de prueba, organizador y venta pública, según su documentación.
2. En `config.js`, configurar el objeto `desarrollo` con la URL y la **clave publicable** de ese proyecto y la raíz de la web de ventas de pruebas. Los valores locales previstos son `http://127.0.0.1:54321` y `http://127.0.0.1:4174/`. Reemplazar el marcador de clave para usar Auth real. Si se cambia el origen de Supabase, ajustar `connect-src` en `index.html`. Nunca copiar claves privadas, tokens de cobro ni `service_role` a este sitio.
3. En Supabase Auth de prueba, activar Google y añadir `http://127.0.0.1:4173/` a **URL Configuration → Redirect URLs**. En la aplicación OAuth de Google para pruebas, autorizar la URL de retorno que indica Supabase, normalmente `http://127.0.0.1:54321/auth/v1/callback` en local. El portal inicia sesión en su propio origen. El comprador usa otro cliente en el sitio de ventas.
4. En `SOCIO.APP/VENDEDORES/config.js` de prueba, configurar `PORTAL_VENDEDORES` como `http://127.0.0.1:4173/`. Servir este proyecto desde su raíz con `python3 -m http.server 4173 --bind 127.0.0.1` y abrir `http://127.0.0.1:4173/`.
5. Crear un perfil en el panel y asignarlo a un evento que tenga entradas y medio de cobro de prueba. Abrir la invitación en otra sesión, revisar el establecimiento, el perfil y el correo antes de confirmar. Compartir el enlace hacia la web pública y comprobar el rendimiento después de la confirmación del proveedor simulado. Comprobar también la desvinculación y verificar que la cuenta anterior pierde acceso al recargar o volver a la pestaña.

## Datos y seguridad

- `sesion.js` quita el fragmento de invitación y los parámetros de Auth de la URL antes de cargar el SDK. Conserva la intención en `sessionStorage` durante la redirección, la consume al volver y descarta intenciones con más de 20 minutos. La invitación se envía en el cuerpo de la RPC autenticada. Se evita enviarla en el retorno a Google, las referencias, la consola y el almacenamiento persistente.
- `vendedores_vincular(p_codigo, p_confirmar)` con `false` permite revisar y con `true` confirmar. El servidor verifica la sesión, limita el uso y canjea el código una sola vez. En la migración de perfiles, `ventas.invitar` establece una vigencia de 72 horas y `ventas.vincular` permite 10 solicitudes por cuenta cada 15 minutos, incluidas las revisiones.
- `vendedores_portal()` calcula el alcance con la identidad autenticada. Devuelve solo las relaciones vigentes, los movimientos de cada titularidad y el enlace público cuando está habilitado. Los cambios de comisión afectan nuevas órdenes. Los pagos son registros externos informados por el organizador.
- El enlace de venta `#/evento/{id}?v={token}` usa un identificador público distinto de la credencial de vinculación. El sitio de venta y el servidor vuelven a validar la atribución.
- Para actualizar Supabase JS, verificar primero la versión de `package.json`, el archivo de bloqueo, la ruta del SDK en `sesion.js`, la política CSP de `index.html` y el hash SRI. Calcular este último con `openssl dgst -sha384 -binary node_modules/@supabase/supabase-js/dist/umd/supabase.js | openssl base64 -A`.

## Activación posterior con autorización

1. Crear o seleccionar el repositorio `fabioboschel-lang/vendedores`. Verificar el código en la rama de desarrollo aislada. Publicar solo los archivos del sitio, `index.html`, `portal.css` y los módulos `*.js` de la raíz, mediante GitHub Pages desde la revisión aprobada.
2. Verificar el dominio en GitHub y configurar el dominio personalizado `vendedores.passflow.space` en Pages. En Hostinger, apuntar el registro CNAME `vendedores` a `fabioboschel-lang.github.io`, sin ruta. Comprobar la emisión del certificado y activar **Enforce HTTPS**.
3. En el proyecto WELINK, añadir `https://vendedores.passflow.space/` a **Redirect URLs** sin sustituir el dominio del organizador. Verificar en Google la URL de retorno de Supabase `https://qexgbswdbwlpydolpcll.supabase.co/auth/v1/callback`. Revisar CORS del acceso a Auth y PostgREST desde ese dominio. El portal no llama a las funciones de cobro.
4. Coordinar las versiones del backend, la web pública y el panel antes de compartir invitaciones. Solo el origen exacto `https://vendedores.passflow.space` selecciona la configuración de producción de `config.js`. Probar el retorno real de OAuth en el entorno autorizado antes de habilitar el acceso general.
5. Si hay que retirar el portal, restaurar la versión publicada anterior o una página de mantenimiento. Deshabilitar el acceso del panel y la atribución nueva según el plan de SOCIO.APP y eventos. Mantener la confirmación de compras pendientes y conservar perfiles, órdenes, movimientos y pagos registrados.

### Enlaces de siete caracteres

Publicar el soporte de ambos formatos en ventas y pagos antes de aplicar la migración
`20261214120000_vendedores_codigo_corto.sql` en WELINK y activar este portal.
Los códigos nuevos se comparten como `#/v/A7k92Bx`. Las asignaciones previas
conservan el token y la URL originales. Los códigos de invitación no cambian.

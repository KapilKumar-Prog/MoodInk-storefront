# MoodInk - Documentacion Tecnica

Ultima revision: 25 de junio de 2026

## 1. Resumen

MoodInk es una tienda web estatica para vender recursos digitales de doodles, packs tematicos y laminas tipo color-in. El frontend se publica en Hostinger como HTML, CSS, JavaScript y assets estaticos. La autenticacion, la base de datos, las funciones server-side y la integracion con Stripe viven en Supabase. Los pagos se procesan con Stripe Checkout y los correos transaccionales de compra se envian con Resend.

El proyecto esta pensado para ser sencillo de desplegar: no hay build step, bundler ni framework frontend. La web se mantiene desde archivos estaticos y se sincroniza a una carpeta lista para Hostinger.

## 2. Estado Actual

- Dominio principal: `https://moodink.es`
- Hosting frontend: Hostinger
- Backend gestionado: Supabase
- Pagos: Stripe Checkout en modo activo/live
- Correos de autenticacion: Supabase Auth SMTP con `doodles@moodink.es`
- Correos de compra: Resend desde `MoodInk <doodles@moodink.es>`
- Descargas digitales: ZIPs publicados en `assets/downloads/`
- Idiomas: espanol e ingles en la interfaz principal

## 3. Estructura Del Repositorio

```text
MoodInk_Completo/
├── index.html
├── moodink_deploy/
│   ├── index.html
│   ├── styles.css
│   ├── main.js
│   ├── .htaccess
│   ├── lib/
│   │   ├── manifest.js
│   │   ├── supabase-config.js
│   │   └── payment-config.js
│   └── assets/
│       ├── hero-video.mp4
│       ├── img/
│       ├── catalog/
│       └── downloads/
├── moodink_hostinger_ready/
├── hostinger_upload/
├── moodink_hostinger_ready.zip
├── supabase/
│   ├── schema.sql
│   ├── README.md
│   ├── email-templates/
│   │   ├── confirm-signup.html
│   │   └── recovery.html
│   └── functions/
│       ├── create-checkout-session/
│       ├── stripe-webhook/
│       └── auth-email-status/
└── docs/
    └── DOCUMENTACION_TECNICA.md
```

### Carpetas Principales

`moodink_deploy/` es la fuente principal del frontend. Cuando se modifica la web, se edita aqui primero.

`moodink_hostinger_ready/` es la copia lista para subir a Hostinger. Debe contener la version final de los archivos publicos.

`hostinger_upload/` es otra copia de staging para subida. Debe mantenerse alineada con `moodink_hostinger_ready/`.

`supabase/` contiene todo lo relacionado con backend: esquema SQL, Edge Functions y plantillas de email.

`docs/` contiene documentacion humana del proyecto.

## 4. Tecnologias

### Frontend

- HTML estatico
- CSS propio, sin framework visual
- JavaScript vanilla
- Supabase JS por CDN
- Assets locales: imagenes, video, SVG, ZIPs
- Apache/LiteSpeed `.htaccess` para cache y MIME types en Hostinger

### Backend

- Supabase Auth para usuarios, sesiones, verificacion por correo y recuperacion de contrasena
- Supabase Postgres para perfiles, pedidos y lineas de pedido
- Supabase Row Level Security para que cada usuario vea sus propios datos
- Supabase Edge Functions para logica server-side

### Pagos Y Correos

- Stripe Checkout para cobrar productos digitales
- Stripe Webhooks para confirmar pagos
- Resend para enviar al cliente el correo de compra con enlaces ZIP
- SMTP de Hostinger/Supabase para correos de Auth

## 5. Frontend

### Archivos Clave

`moodink_deploy/index.html`

Define la estructura de la pagina: cabecera, navegacion, hero con video, catalogo, packs, proceso de compra, historia, testimonios, FAQ, footer, modales base y scripts.

`moodink_deploy/styles.css`

Contiene todo el sistema visual: variables, layout responsive, header, modales, catalogo, tarjetas, carrito, cuenta, footer, botones, progreso de scroll y adaptaciones moviles.

`moodink_deploy/main.js`

Contiene toda la logica del cliente:

- render del catalogo
- filtros
- modales de detalle
- carrito
- login/registro/recuperacion
- historial de compras
- checkout
- retorno de Stripe
- traduccion ES/EN
- cookies
- menu movil
- refresco diario de cache

`moodink_deploy/lib/manifest.js`

Es el manifiesto de contenido. Guarda marca, redes sociales, textos, productos, packs, testimonios y filtros.

`moodink_deploy/lib/supabase-config.js`

Guarda configuracion publica de Supabase: URL, anon key y redirect URL. La anon key puede estar en frontend; no es una clave secreta.

`moodink_deploy/lib/payment-config.js`

Guarda el endpoint publico de la Edge Function `create-checkout-session`.

## 6. Modelo De Datos Del Catalogo

Los productos estan definidos principalmente en `lib/manifest.js`. Cada producto debe tener un `id` estable. Ese mismo `id` se repite en:

- `moodink_deploy/lib/manifest.js`
- `supabase/functions/create-checkout-session/index.ts`
- `supabase/functions/stripe-webhook/index.ts`
- `moodink_deploy/assets/downloads/{id}.zip`

Si un ID cambia en un sitio y no en otro, fallaran el pago, el historial o el correo de descarga.

### IDs Individuales

Tematicos:

- `t-carnaval`
- `t-halloween`
- `t-navidad`
- `t-valentin`

Doodles:

- `d-varios-1`
- `d-varios-2`
- `d-comidas`
- `d-trabajo`
- `d-paises`

Color-in:

- `c-hogar-1`
- `c-hogar-2`
- `c-momentos`
- `c-mas-cosas`
- `c-deporte`
- `c-tiempo`
- `c-cute-1`
- `c-cute-2`
- `c-cute-3`

### IDs De Packs

- `pack-0`: Pack Tematicos
- `pack-1`: Pack Doodles
- `pack-2`: Pack Color-in
- `pack-3`: Personalizado

Los packs `pack-0`, `pack-1` y `pack-2` tienen ZIP descargable. `pack-3` representa una solicitud personalizada y no funciona como descarga automatica.

## 7. Assets Y Descargas

Las imagenes de catalogo se muestran desde:

```text
assets/catalog/tematicos/
assets/catalog/doodles/
assets/catalog/color-in/
```

Los ZIPs comprables se descargan desde:

```text
assets/downloads/
```

Ejemplos:

```text
assets/downloads/t-halloween.zip
assets/downloads/d-varios-1.zip
assets/downloads/pack-2.zip
```

La Edge Function `stripe-webhook` genera el enlace de descarga con:

```text
DOWNLOAD_BASE_URL + /assets/downloads/{product_id}.zip
```

En produccion `DOWNLOAD_BASE_URL` debe ser:

```text
https://moodink.es
```

## 8. Autenticacion

MoodInk usa Supabase Auth con email y contrasena.

### Registro

El formulario pide:

- nombre
- email
- contrasena
- repetir contrasena
- consentimiento de promociones
- aceptacion de terminos y privacidad

Al registrarse, Supabase envia un email de verificacion. El remitente configurado debe ser `doodles@moodink.es`.

La plantilla HTML esta en:

```text
supabase/email-templates/confirm-signup.html
```

### Login

El login usa `supabase.auth.signInWithPassword`. Cuando el usuario entra correctamente:

- se actualiza la UI
- aparece el saludo con su nombre
- se muestran opciones de cuenta
- el modal se cierra automaticamente a los 3 segundos

### Mensajes De Error

Para mostrar mensajes mas claros, existe la funcion `auth-email-status`.

Flujo:

1. El login falla.
2. El frontend consulta si ese email existe.
3. Si no existe, muestra un mensaje tipo "este correo no existe".
4. Si existe, muestra que la contrasena es incorrecta.

Nota de seguridad: este comportamiento mejora la experiencia, pero tambien permite distinguir si un email esta registrado. Si en el futuro se quiere una postura mas estricta, se puede volver al mensaje generico de Supabase.

### Recuperacion De Contrasena

La recuperacion usa Supabase Auth. La plantilla esta en:

```text
supabase/email-templates/recovery.html
```

## 9. Base De Datos

El esquema principal esta en:

```text
supabase/schema.sql
```

### Tablas

`public.profiles`

Guarda datos basicos de usuario.

Campos principales:

- `id`: UUID, referencia a `auth.users`
- `name`
- `email`
- `created_at`

`public.orders`

Guarda pedidos.

Campos principales:

- `id`
- `user_id`
- `email`
- `stripe_session_id`
- `status`
- `currency`
- `total_cents`
- `created_at`

Estados usados:

- `pending`: checkout creado, pago aun no confirmado
- `paid`: pago confirmado por webhook
- `expired`: checkout expirado

`public.order_items`

Guarda productos dentro de cada pedido.

Campos principales:

- `id`
- `order_id`
- `product_id`
- `name`
- `category`
- `unit_amount_cents`
- `quantity`
- `created_at`

### Row Level Security

RLS esta activado en las tres tablas.

Politicas actuales:

- El usuario puede ver y actualizar su propio perfil.
- El usuario puede ver sus propios pedidos.
- El usuario puede ver items de pedidos que le pertenecen.

Las inserciones y actualizaciones de pedidos no las hace el navegador: las hace la Edge Function con service role.

### Grants

Supabase ha endurecido cambios alrededor de privilegios en esquemas nuevos. Si en un proyecto nuevo las APIs no pueden leer tablas aunque RLS este bien, revisar que existan permisos explicitos para `anon` y `authenticated` donde corresponda. RLS sigue siendo la barrera de seguridad principal.

## 10. Edge Functions

### `create-checkout-session`

Ruta local:

```text
supabase/functions/create-checkout-session/index.ts
```

Responsabilidad:

1. Recibir el carrito desde el navegador.
2. Validar CORS.
3. Validar productos contra un catalogo server-side.
4. Leer el usuario desde el bearer token de Supabase.
5. Crear un `orderId`.
6. Crear una sesion de Stripe Checkout.
7. Insertar `orders` con estado `pending`.
8. Insertar `order_items`.
9. Devolver la URL de Stripe al frontend.

Esta funcion no debe aceptar precios enviados desde el navegador. Los importes viven dentro del catalogo server-side de la funcion.

### `stripe-webhook`

Ruta local:

```text
supabase/functions/stripe-webhook/index.ts
```

Responsabilidad:

1. Recibir eventos de Stripe.
2. Verificar la firma con `STRIPE_WEBHOOK_SECRET`.
3. En `checkout.session.completed`, marcar el pedido como `paid`.
4. Guardar email, session id, total y moneda.
5. Enviar email de compra con Resend.
6. En `checkout.session.expired`, marcar el pedido como `expired`.

Eventos requeridos en Stripe:

- `checkout.session.completed`
- `checkout.session.expired`

### `auth-email-status`

Ruta local:

```text
supabase/functions/auth-email-status/index.ts
```

Responsabilidad:

Consultar Supabase Auth Admin para saber si existe un email despues de un fallo de login. Usa `SERVICE_ROLE_KEY`, por eso vive exclusivamente en Edge Functions.

## 11. Secretos De Supabase

Los secretos se configuran en Supabase Dashboard > Edge Functions > Secrets. No deben estar en archivos frontend.

Secretos actuales:

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `SERVICE_ROLE_KEY`
- `RESEND_API_KEY`
- `SITE_URL`
- `ALLOWED_ORIGIN`
- `ALLOWED_ORIGINS` si se quieren varios origenes separados por coma
- `DOWNLOAD_BASE_URL`
- `PURCHASE_EMAIL_FROM`

Valores publicos recomendados:

```text
SITE_URL=https://moodink.es
ALLOWED_ORIGIN=https://moodink.es
DOWNLOAD_BASE_URL=https://moodink.es
PURCHASE_EMAIL_FROM=MoodInk <doodles@moodink.es>
```

Nunca guardar en Git ni en archivos publicos:

- claves `sk_live_` o `sk_test_` de Stripe
- service role key de Supabase
- webhook signing secret de Stripe
- API key de Resend

## 12. Stripe

El checkout se crea desde la Edge Function, no desde el navegador. Esto evita exponer claves secretas y evita que el usuario pueda manipular precios.

### Flujo De Pago

1. Usuario anade productos al carrito.
2. Usuario inicia sesion.
3. Frontend llama a `create-checkout-session`.
4. Supabase crea pedido `pending`.
5. Supabase devuelve URL de Stripe Checkout.
6. Usuario paga en Stripe.
7. Stripe redirige a `https://moodink.es/?checkout=success&session_id=...`.
8. El frontend limpia el carrito y muestra confirmacion visual.
9. Stripe envia webhook.
10. `stripe-webhook` marca pedido como `paid`.
11. `stripe-webhook` envia email con descarga ZIP.
12. En "Mis compras", el usuario ve solo pedidos `paid`.

### Webhook En Produccion

Endpoint:

```text
https://epzbfriyipztvptjiwdt.supabase.co/functions/v1/stripe-webhook
```

Eventos:

```text
checkout.session.completed
checkout.session.expired
```

Al cambiar de test a live hay que cambiar tanto la `STRIPE_SECRET_KEY` como la `STRIPE_WEBHOOK_SECRET`. Las de test y live no son intercambiables.

## 13. Resend Y Emails De Compra

Resend envia el email de compra cuando Stripe confirma el pago. El correo incluye:

- seccion en espanol
- seccion en ingles
- botones de descarga ZIP
- pie legal
- correo de contacto `doodles@moodink.es`

El dominio `moodink.es` debe estar verificado en Resend mediante DNS.

Si el email no llega:

1. Revisar que `RESEND_API_KEY` exista en Supabase Secrets.
2. Revisar que `PURCHASE_EMAIL_FROM` sea valido.
3. Revisar logs de `stripe-webhook`.
4. Revisar en Resend si el envio fue aceptado o rechazado.
5. Confirmar que el webhook recibio `checkout.session.completed`.

## 14. Historial De Compras

El usuario accede desde el menu de cuenta. El frontend lee:

```text
orders
order_items
```

Filtro importante:

```text
status = paid
```

Esto evita mostrar compras `pending` que se crearon al abrir Stripe pero no se pagaron.

Cada compra muestra:

- total
- fecha
- estado
- productos
- enlaces de descarga ZIP cuando aplica

## 15. Internacionalizacion

La web soporta ES/EN mediante JavaScript. No hay rutas separadas por idioma. El switch de idioma cambia textos de interfaz y contenido dinamico.

La funcion helper principal en `main.js` es:

```text
ui(es, en)
```

Al anadir textos visibles, deben crearse ambas versiones.

## 16. Cookies Y Consentimiento

La web incluye banner de cookies con opciones:

- aceptar
- aceptar esenciales
- rechazar

La decision se guarda en localStorage:

```text
moodink-cookie-consent
```

Si se anaden herramientas de analitica o marketing, deben respetar esta decision antes de cargar scripts no esenciales.

## 17. Cache Y Versionado

Hostinger puede cachear CSS y JS. Para evitar que los usuarios sigan viendo una version vieja, `index.html` carga assets con query string:

```html
styles.css?v=YYYYMMDDx
main.js?v=YYYYMMDDx
```

Cuando se modifica `styles.css`, `main.js` o una config importante, hay que subir la version de cache.

`main.js` tambien tiene una comprobacion diaria de build para refrescar si detecta que el HTML publicado apunta a otra version de `main.js`.

## 18. Despliegue En Hostinger

### Archivos Que Se Suben

Se sube el contenido de:

```text
moodink_hostinger_ready/
```

No se sube la carpeta `supabase/` a Hostinger. Supabase se despliega desde su propio dashboard.

### Flujo Recomendado

1. Editar en `moodink_deploy/`.
2. Comprobar cambios en local.
3. Actualizar versiones `?v=` en `moodink_deploy/index.html`.
4. Copiar cambios a `moodink_hostinger_ready/`.
5. Copiar cambios a `hostinger_upload/`.
6. Regenerar `moodink_hostinger_ready.zip`.
7. Subir el contenido a Hostinger.
8. Abrir `https://moodink.es` en modo normal y movil.
9. Probar login, catalogo, carrito y contacto.

### `.htaccess`

El archivo `.htaccess` define:

- no cache agresiva para HTML/CSS/JS/JSON
- cache mas larga para imagenes/video/fuentes
- MIME types para `.webp`, `.js`, `.mp4`, `.css`

## 19. Despliegue En Supabase

Cuando cambie una Edge Function:

1. Abrir Supabase Dashboard.
2. Ir a Edge Functions.
3. Abrir la funcion correspondiente.
4. Sustituir el contenido de `index.ts`.
5. Deploy updates.
6. Revisar logs.
7. Probar el flujo afectado.

Cuando cambie la base de datos:

1. Abrir SQL Editor.
2. Ejecutar cambios SQL.
3. Revisar RLS y grants.
4. Probar desde la UI con usuario real.

## 20. Seguridad

Buenas practicas ya aplicadas:

- Las claves secretas no estan en frontend.
- Los precios se validan server-side.
- El pago real se confirma solo por webhook.
- El historial muestra pedidos del usuario mediante RLS.
- Los pedidos se insertan con service role desde Edge Functions.
- Los correos de compra se generan tras `checkout.session.completed`.

Riesgos o puntos a vigilar:

- Los ZIPs estan publicados como archivos estaticos. Un usuario con el enlace podria compartirlos. Para una fase mas avanzada, se pueden mover a Supabase Storage privado con signed URLs temporales.
- `auth-email-status` distingue si existe un email. Es util para UX, pero reduce privacidad frente a enumeracion de cuentas.
- El frontend no tiene tests automatizados. Conviene probar manualmente cada despliegue.

## 21. Troubleshooting

### El checkout dice que no puede conectar con la pasarela

Revisar:

- `payment-config.js` apunta a `create-checkout-session`.
- La funcion esta desplegada.
- `STRIPE_SECRET_KEY` existe.
- `SERVICE_ROLE_KEY` existe.
- `ALLOWED_ORIGIN` incluye `https://moodink.es`.
- Logs de la Edge Function.

### Stripe cobra pero el pedido queda `pending`

Revisar:

- Webhook activo en el modo correcto de Stripe.
- Endpoint exacto de `stripe-webhook`.
- Evento `checkout.session.completed` seleccionado.
- `STRIPE_WEBHOOK_SECRET` live/test correcto.
- Logs de `stripe-webhook`.

### El pedido se marca como `paid` pero no llega email

Revisar:

- `RESEND_API_KEY`.
- Dominio verificado en Resend.
- `PURCHASE_EMAIL_FROM`.
- Logs de `stripe-webhook`.
- Panel de Resend.

### El usuario no ve compras

Revisar:

- Pedido tiene `user_id`.
- Pedido tiene `status = paid`.
- RLS permite select al propietario.
- La sesion de Supabase esta activa.

### El usuario ve cambios antiguos

Revisar:

- Query strings `?v=`.
- Cache de Hostinger.
- `.htaccess`.
- Prueba en incognito o forzar recarga.

## 22. Checklist Antes De Produccion

- Stripe en live mode.
- Webhook live configurado.
- Compra real pequena probada.
- Pedido cambia a `paid`.
- Email de descarga llega.
- ZIP descarga correctamente.
- Registro/verificacion por correo funciona.
- Recuperacion de contrasena funciona.
- Contacto `mailto:doodles@moodink.es` abre app de correo.
- Footer legal abre modales correctos.
- Movil: menu, filtros, modales y botones alineados.
- Idiomas ES/EN revisados.

## 23. Mantenimiento Recomendado

Para anadir un producto:

1. Crear carpeta en `assets/catalog/...`.
2. Anadir imagenes `image00001.png`, etc.
3. Crear ZIP en `assets/downloads/{id}.zip`.
4. Anadir producto en `manifest.js`.
5. Anadir producto y precio en `create-checkout-session`.
6. Anadir producto en `stripe-webhook` si necesita descarga individual.
7. Probar detalle, carrito, checkout, email e historial.

Para cambiar precios:

1. Cambiar precio visual en `manifest.js`.
2. Cambiar precio real en `create-checkout-session`.
3. Actualizar copies si se menciona el precio.
4. Redeploy de Edge Function.
5. Subir frontend.

Para cambiar textos:

1. Buscar el texto en `manifest.js`, `index.html` o `main.js`.
2. Cambiar ES y EN.
3. Revisar version movil.
4. Subir version cacheada.

## 24. Memoria Operativa Para Codex

Existe un skill local creado para futuras conversaciones:

```text
C:\Users\Kapil Kumar\.codex\skills\moodink-project
```

Usalo cuando se trabaje en MoodInk. Contiene mapa del proyecto, IDs, flujos de despliegue y reglas para no perder contexto aunque se borre esta conversacion.


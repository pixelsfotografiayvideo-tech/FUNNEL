# Reuniones dinámicas

Cada cliente tiene su propio link: `pixelsfotografiayvideo.com/reunion/<código>`.
Los datos están en una Google Sheet. Para crear o cambiar una reunión **no hace falta deploy**: se cargan en el panel (o directo en la planilla) y el cliente ve el cambio al recargar.

- **Panel:** `pixelsfotografiayvideo.com/panel-reuniones` (entra con clave)
- **Respaldo:** si el panel falla, se puede hacer todo desde la planilla.

---

## Instalación (una sola vez, unos 15 minutos)

### 1. Subir los archivos al repo
Copiá todo el contenido del zip en la **raíz** del repo que publica `pixelsfotografiayvideo.com`:

```
reunion/            ← la página de cada cliente
panel-reuniones/    ← el panel
reuniones/          ← este manual y el script (no se ven en la web)
netlify.toml        ← la regla que manda /reunion/* a la plantilla
```

El `netlify.toml` del zip ya incluye lo que tenía el repo FUNNEL (al 5/11/2026) más las reglas nuevas, así que se puede reemplazar. Si alguien lo cambió después de esa fecha, hay que copiar solo los bloques nuevos (desde "Reuniones dinámicas") adentro del que existe.

### 2. Crear la planilla
1. Entrá a [sheets.new](https://sheets.new) con tu cuenta de Google. Ponele de nombre **PIX · Reuniones**.
2. Menú **Extensiones → Apps Script**.
3. Borrá lo que aparece, pegá todo el contenido de `reuniones/Code.gs` y tocá **Guardar** (el ícono del disquete).
4. Arriba, en el desplegable de funciones, elegí **setup** y tocá **Ejecutar**.
5. Google pide permiso: **Revisar permisos** → elegí tu cuenta → **Configuración avanzada** → **Ir a… (no seguro)** → **Permitir**. El aviso aparece porque el script es tuyo y Google no lo revisó; es normal.
6. Abajo aparece el **Registro de ejecución** con la línea `CLAVE DEL PANEL: xxxx-xxxx-xxxx`. **Copiala y guardala**: no se vuelve a mostrar.

### 3. Publicar el script
7. Arriba a la derecha: **Implementar → Nueva implementación**. En el engranaje elegí **Aplicación web**.
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier persona**
   - Tocá **Implementar** y copiá la URL que termina en `/exec`.
8. En el repo, abrí `reunion/config.js`, pegá esa URL donde dice `PEGAR_ACA…` y hacé commit. Este es el único deploy.

### 4. Revisar la pestaña Config de la planilla
- **Dominio:** `pixelsfotografiayvideo.com` (con esto se arman los links).
- **WhatsApp:** el número al que llegan las respuestas, sin espacios ni `+`.

Listo. Entrá a `pixelsfotografiayvideo.com/panel-reuniones`, pegá la clave y creá una reunión de prueba.

---

## Uso diario

### Desde el panel (lo normal)
1. **+ Nueva** → nombre (lo que va en "Hola, …"), día, hora.
2. Elegí **Zoom** (pegás el link) o **Presencial** (lugar + dirección; la página muestra "Reunión en Café Habana", la dirección y un botón "Cómo llegar").
3. **Guardar y obtener link**. Se guarda todo de una vez.
4. **Copiar link** o **Mandar por WhatsApp**.

Para cambiar algo: tocá la reunión en la lista, editá y volvé a guardar. El link no cambia.

### Desde la planilla (si el panel no anda)
En la pestaña **Reuniones**, escribí el **Nombre** en una fila nueva: el código y el link se crean solos. Completá el resto de las columnas. En **Hora** escribí `18:30`.

### Respuestas del cuestionario
Cuando el cliente toca el botón verde pasan dos cosas a la vez:
- Te llega el WhatsApp ordenado, como siempre.
- Las respuestas se guardan en la pestaña **Respuestas** y en **Reuniones** se marca la fecha en **Respondió**. En el panel aparece "Respondió".

Mientras el cliente completa, lo que escribe queda guardado en su celular: si cierra la página y vuelve, sigue donde estaba.

### Pausar una reunión
Tildá **Pausar** en el panel (o poné `Pausada` en la columna Estado). El cliente ve "no disponible", sin datos. No borres filas: quedan como historial.

---

## Qué no tocar
- Columnas con encabezado **rojo** (Código, Link, Respondió, Creada): son automáticas.
- El código de una reunión ya enviada: si cambia, el link deja de funcionar.

## Si perdés la clave
En la planilla: menú **Reuniones → Crear clave nueva del panel** (si no ves el menú, recargá la planilla). La anterior deja de funcionar.

## Si más adelante cambia `Code.gs`
Pegalo de nuevo en Apps Script → **Implementar → Gestionar implementaciones → lápiz → Versión: Nueva versión → Implementar**. La URL no cambia.

## Para cambiar textos fijos
- Textos de la página (consejo, preguntas, firma): `reunion/index.html`.
- Si agregás o sacás preguntas, actualizá también la lista `PREGUNTAS` en `reunion/reunion.js` y en `Code.gs`.

Este repo es público: nunca pongas datos de clientes en los archivos. Todo eso va en la planilla.

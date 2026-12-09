# Control de accesos – Área de Imagen (Clínica Medilab)

Aplicativo web para Netlify, sin cuentas ni registro para quienes llenan el formulario.

Una sola página con dos pestañas, abierta para quien tenga el enlace (sin contraseña):

- **Control de accesos** (`/`): listado con la columna ✓/X (clic para cambiar), fila para agregar personas, observaciones editables y solicitudes recibidas (Aprobar ✓ / Rechazar). Descarga el listado en Excel y en PDF con el formato del reporte de parqueadero.
- **Solicitar acceso** (`/#solicitar`): la persona llena cédula, apellidos, nombres, departamento, correo y motivo, y descarga su comprobante en PDF con el encabezado de la clínica.

> Cualquier persona que tenga el enlace puede cambiar el listado. Compártalo solo con quien corresponda.
- Los datos se guardan en **Netlify Blobs**, el almacenamiento incluido en Netlify, sin costo adicional en el plan gratuito. La primera vez que entra al panel se cargan automáticamente las 29 personas actuales.

## Estructura

```
public/                 páginas (formulario, panel, estilos, logo)
netlify/functions/api/  servidor: guarda solicitudes y listado
netlify.toml            configuración de Netlify
package.json            dependencia @netlify/blobs
```

## Publicar (opción recomendada: GitHub + Netlify)

1. Cree un repositorio en GitHub (puede ser privado) y suba **todo el contenido de esta carpeta**. En la web de GitHub use "Add file → Upload files" y arrastre las carpetas.
2. En Netlify: **Add new site → Import an existing project → GitHub** y elija el repositorio. Netlify detecta la configuración por sí solo; presione **Deploy**.
3. **Correo automático con el PDF** (ver sección siguiente).
4. Listo:
   - Control de accesos: `https://SU-SITIO.netlify.app/`
   - Enlace directo a la solicitud: `https://SU-SITIO.netlify.app/#solicitar`

> Importante: **no use "arrastrar y soltar" (Netlify Drop)**. Esa opción publica solo las páginas, sin el servidor, y el formulario no guardaría nada.

## Correo automático con el PDF (Resend)

Cada vez que alguien envía una solicitud, el comprobante PDF se genera solo y se envía a **egparrax@gmail.com** con los datos en el cuerpo del correo. También se envía el PDF del listado cada vez que se presiona "Descargar PDF" en Control de accesos.

1. Cree una cuenta gratuita en https://resend.com **con el correo egparrax@gmail.com**. Sin dominio propio, Resend solo entrega al correo de la cuenta.
2. En Resend: **API Keys → Create API Key** (permiso "Sending access") y copie la clave (empieza con `re_`).
3. En Netlify: **Site configuration → Environment variables → Add a variable**
   - Key: `RESEND_API_KEY`  ·  Value: la clave copiada.
4. En Netlify: **Deploys → Trigger deploy → Deploy site**.
5. Haga una solicitud de prueba. Si no llega, revise la carpeta de Spam y marque el correo como "No es spam".

Opcional: `CORREO_DESTINO` cambia el correo que recibe (requiere dominio verificado en Resend si no es el de la cuenta).

## Publicar con la línea de comandos (alternativa)

```
npm install
npx netlify-cli login
npx netlify-cli init        # crea o enlaza el sitio
npx netlify-cli env:set RESEND_API_KEY "re_..."
npx netlify-cli deploy --prod
```

## Notas

- El formulario tiene una trampa oculta contra bots y valida cédula (solo números, de 6 a 13 dígitos) y correo.
- El Coordinador ("Ing. Eduardo Parra Celi") se cambia en `public/comun.js` y en el encabezado de `public/index.html`.
- `public/admin.html` solo redirige a la página principal (por si alguien guardó el enlace anterior).

# Control de accesos – Área de Imagen (Clínica Medilab)

Aplicativo web para Netlify, sin cuentas ni registro para quienes llenan el formulario.

- **Formulario público** (`/`): la persona llena cédula, apellidos, nombres, departamento, correo y motivo, y descarga su comprobante en PDF con el encabezado de la clínica.
- **Panel de administración** (`/admin.html`): se protege con contraseña. Muestra el listado con la columna ✓/X (clic para cambiar), una fila para agregar personas, observaciones editables y las solicitudes recibidas (Aprobar ✓ / Rechazar). Descarga el listado en Excel y en PDF con el formato del reporte de parqueadero.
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
3. En Netlify: **Site configuration → Environment variables → Add a variable**:
   - Key: `ADMIN_PASSWORD`
   - Value: la contraseña que usará para el panel.
   Luego vaya a **Deploys → Trigger deploy → Deploy site** para que la tome.
4. Listo:
   - Formulario para enviar a las personas: `https://SU-SITIO.netlify.app/`
   - Panel: `https://SU-SITIO.netlify.app/admin.html`

> Importante: **no use "arrastrar y soltar" (Netlify Drop)**. Esa opción publica solo las páginas, sin el servidor, y el formulario no guardaría nada.

## Publicar con la línea de comandos (alternativa)

```
npm install
npx netlify-cli login
npx netlify-cli init        # crea o enlaza el sitio
npx netlify-cli env:set ADMIN_PASSWORD "su-contraseña"
npx netlify-cli deploy --prod
```

## Notas

- El formulario tiene una trampa oculta contra bots y valida cédula (solo números, de 6 a 13 dígitos) y correo.
- El Coordinador ("Ing. Eduardo Parra Celi") se cambia en `public/comun.js` y en el encabezado de `public/index.html` y `public/admin.html`.
- Para cambiar la contraseña, edite la variable `ADMIN_PASSWORD` en Netlify y vuelva a publicar.

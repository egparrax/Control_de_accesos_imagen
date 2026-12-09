// Funciones compartidas: fecha, encabezado institucional en PDF, descarga de archivos.
const MES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const AHORA = new Date();
const HOY = `${String(AHORA.getDate()).padStart(2,'0')}/${String(AHORA.getMonth()+1).padStart(2,'0')}/${AHORA.getFullYear()}`;
const PERIODO = `${MES[AHORA.getMonth()]} ${AHORA.getFullYear()}`;
const COORDINADOR = 'Ing. Eduardo Parra Celi';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const up = s => String(s || '').trim().toUpperCase();

document.addEventListener('DOMContentLoaded', () => {
  const h = $('#hoy'), p = $('#per');
  if (h) h.textContent = HOY;
  if (p) p.textContent = PERIODO;
});

// Etiquetas de columnas para la vista de celular
new MutationObserver(() => {
  for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
    let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan;
    c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
  }
}).observe(document, { childList: true, subtree: true });

let _logo;
async function logoDataUrl() {
  if (_logo) return _logo;
  const blob = await (await fetch('logo.png')).blob();
  _logo = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
  return _logo;
}

function descargar(nombre, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// Encabezado igual al reporte de parqueadero: logo | título, y filas azules de Coordinador, Fecha y Periodo.
async function pdfConEncabezado(titulo, orientacion = 'landscape') {
  const doc = new jspdf.jsPDF({ orientation: orientacion, unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), M = 12, L = 85, R = W - 2 * M - L;
  doc.setDrawColor(0); doc.rect(M, 10, W - 2 * M, 22); doc.line(M + L, 10, M + L, 32);
  doc.addImage(await logoDataUrl(), 'PNG', M + 8, 13.5, 69, 15);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
  doc.text('ÁREA DE TECNOLOGÍAS DE LA INFORMACIÓN Y COMUNICACIÓN', M + L + R / 2, 18.5, { align: 'center' });
  doc.text(doc.splitTextToSize(titulo, R - 6), M + L + R / 2, 25, { align: 'center' });
  [['Coordinador de Área:', COORDINADOR], ['Fecha de Informe', HOY], ['Periodo', PERIODO]].forEach(([k, v], i) => {
    const y = 32 + i * 6;
    doc.setFillColor(48, 84, 150); doc.rect(M, y, L, 6, 'FD');
    doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.text(k, M + L / 2, y + 4, { align: 'center' });
    doc.setTextColor(0); doc.rect(M + L, y, R, 6); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(v, M + L + R / 2, y + 4.1, { align: 'center' });
  });
  doc.setFont('helvetica', 'bold');
  return { doc, W, M, y: 50 };
}

async function crearComprobante(s) {
  const { doc, W, M, y } = await pdfConEncabezado('SOLICITUD DE ACCESO – ÁREA DE IMAGEN', 'portrait');
  doc.autoTable({
    startY: y + 6, margin: { left: M, right: M }, theme: 'grid',
    body: [['Nro. de solicitud', s.id], ['Cédula', s.cedula], ['Apellidos', up(s.apellidos)], ['Nombres', up(s.nombres)], ['Departamento', up(s.departamento)], ['Correo', s.correo], ['Motivo', s.motivo || '—'], ['Fecha de envío', new Date(s.fecha).toLocaleString('es-EC')], ['Estado', 'Pendiente de aprobación']],
    styles: { fontSize: 10, cellPadding: 2.6 }, columnStyles: { 0: { fontStyle: 'bold', fillColor: [48, 84, 150], textColor: 255, cellWidth: 48 } }
  });
  const fy = doc.lastAutoTable.finalY + 30;
  doc.line(W / 2 - 40, fy, W / 2 + 40, fy); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  doc.text('Firma del solicitante', W / 2, fy + 5, { align: 'center' });
  doc.setFontSize(8); doc.text('Documento realizado con la finalidad de cumplir con las normativas y estatutos presentes de CEVASCOP S.A.', W / 2, fy + 18, { align: 'center' });
  return doc.output('blob');
}

const blobABase64 = blob => new Promise((r, j) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.onerror = j; fr.readAsDataURL(blob); });

// Envía el PDF al correo de la Coordinación (lo hace el servidor; la persona no ve el correo destino).
async function enviarPDFporCorreo(datos, blob) {
  const r = await fetch('/api/correo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...datos, pdf: await blobABase64(blob) }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'No se pudo enviar el correo.');
  return j;
}

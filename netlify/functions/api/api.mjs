// API del Control de Accesos – Área de Imagen (Clínica Medilab)
// Rutas públicas:   POST /api/solicitudes
// Rutas de control (abiertas a quien tenga el enlace, sin contraseña):
//                   GET  /api/admin/data
//                   POST /api/admin/persona          (crear o actualizar una persona)
//                   DELETE /api/admin/persona/:id
//                   POST /api/admin/solicitud/:id    (aprobar / rechazar)
// Correo:           POST /api/correo   (envía el PDF generado al correo de la Coordinación)
// Variables en Netlify: RESEND_API_KEY (obligatoria para el correo) y CORREO_DESTINO (opcional).
import { getStore } from "@netlify/blobs";
import seed from "./seed.mjs";

export const config = { path: "/api/*" };

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

const clean = (v, max = 200) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const up = (v, max) => clean(v, max).toUpperCase();
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

async function loadPersonas(store) {
  const list = await store.get("personas", { type: "json" });
  if (list) return list;
  await store.setJSON("personas", seed); // primera vez: carga el listado inicial
  return seed;
}

function personaFrom(b, prev = {}) {
  const acceso = b.acceso === "X" ? "X" : "✓";
  return {
    id: prev.id || clean(b.id, 40) || newId(),
    cedula: clean(b.cedula ?? prev.cedula, 13),
    apellidos: up(b.apellidos ?? prev.apellidos, 80),
    nombres: up(b.nombres ?? prev.nombres, 80),
    departamento: up(b.departamento ?? prev.departamento, 60),
    acceso,
    obs: clean(b.obs ?? prev.obs, 300),
    creado: prev.creado || Date.now(),
  };
}

const env = (k) => (globalThis.Netlify?.env?.get?.(k)) ?? process.env[k];
const escH = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Envía un correo con el PDF adjunto usando Resend (https://resend.com).
async function enviarCorreo({ asunto, filas, archivo, pdfBase64 }) {
  const key = env("RESEND_API_KEY");
  if (!key) return { ok: false, error: "Falta configurar RESEND_API_KEY en Netlify." };
  const destino = env("CORREO_DESTINO") || "egparrax@gmail.com";
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#141a24">
    <h2 style="color:#305496;margin:0 0 12px">${escH(asunto)}</h2>
    <table style="border-collapse:collapse">${filas.map(([k, v]) => `<tr><td style="background:#305496;color:#fff;padding:6px 10px;font-weight:bold">${escH(k)}</td><td style="border:1px solid #d9dee7;padding:6px 10px">${escH(v)}</td></tr>`).join("")}</table>
    <p style="color:#5c6470;font-size:12px;margin-top:16px">Se adjunta el PDF. Mensaje automático del Control de accesos – Área de Imagen, Clínica Medilab.</p></div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: env("CORREO_REMITENTE") || "Accesos Imagen Medilab <onboarding@resend.dev>",
      to: [destino],
      subject: asunto,
      html,
      attachments: [{ filename: archivo, content: pdfBase64 }],
    }),
  });
  if (!r.ok) return { ok: false, error: "El servicio de correo respondió " + r.status + ": " + (await r.text()).slice(0, 200) };
  return { ok: true };
}

const pdfValido = (b64) => typeof b64 === "string" && b64.length < 4_000_000 && b64.startsWith("JVBER"); // "%PDF" en base64

export default async (req) => {
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const store = getStore({ name: "accesos-imagen", consistency: "strong" });
  let body = {};
  if (req.method === "POST") { try { body = await req.json(); } catch { return json({ error: "Datos no válidos." }, 400); } }

  // ---------- Público: enviar solicitud ----------
  if (req.method === "POST" && parts[0] === "solicitudes" && parts.length === 1) {
    if (body.website) return json({ ok: true, id: "x", fecha: Date.now() }); // trampa anti-bots
    const s = {
      id: newId(),
      cedula: clean(body.cedula, 13),
      apellidos: up(body.apellidos, 80),
      nombres: up(body.nombres, 80),
      departamento: up(body.departamento, 60),
      correo: clean(body.correo, 120).toLowerCase(),
      motivo: clean(body.motivo, 500),
      fecha: Date.now(),
      estado: "pendiente",
    };
    if (!/^\d{6,13}$/.test(s.cedula)) return json({ error: "La cédula debe tener solo números (6 a 13 dígitos)." }, 400);
    if (!s.apellidos || !s.nombres || !s.departamento) return json({ error: "Complete apellidos, nombres y departamento." }, 400);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.correo)) return json({ error: "Revise el correo." }, 400);
    await store.setJSON("sol/" + s.id, s);
    return json({ ok: true, id: s.id, fecha: s.fecha });
  }

  // ---------- Correo con el PDF ----------
  if (req.method === "POST" && parts[0] === "correo") {
    if (!pdfValido(body.pdf)) return json({ error: "El archivo no es un PDF válido." }, 400);
    if (body.tipo === "solicitud") {
      const key = "sol/" + clean(body.id, 40);
      const s = await store.get(key, { type: "json" });
      if (!s) return json({ error: "La solicitud no existe." }, 404);
      if (s.correoEnviado) return json({ ok: true, yaEnviado: true }); // un solo correo por solicitud
      const r = await enviarCorreo({
        asunto: `Solicitud de acceso – Área de Imagen: ${s.apellidos} ${s.nombres}`,
        filas: [["Cédula", s.cedula], ["Apellidos", s.apellidos], ["Nombres", s.nombres], ["Departamento", s.departamento], ["Correo", s.correo], ["Motivo", s.motivo || "—"], ["Fecha", new Date(s.fecha).toLocaleString("es-EC", { timeZone: "America/Guayaquil" })]],
        archivo: `Solicitud_Acceso_Imagen_${s.cedula}.pdf`,
        pdfBase64: body.pdf,
      });
      if (!r.ok) return json({ error: r.error }, 502);
      await store.setJSON(key, { ...s, correoEnviado: Date.now() });
      return json({ ok: true });
    }
    if (body.tipo === "listado") {
      const ultimo = (await store.get("ultimoCorreoListado", { type: "json" })) || 0;
      if (Date.now() - ultimo < 30_000) return json({ error: "Espere 30 segundos antes de enviar otro listado." }, 429);
      const r = await enviarCorreo({
        asunto: "Listado de accesos – Área de Imagen",
        filas: [["Personas en el listado", clean(body.total, 10)], ["Con acceso ✓", clean(body.ok, 10)], ["Acceso prohibido X", clean(body.no, 10)], ["Generado", new Date().toLocaleString("es-EC", { timeZone: "America/Guayaquil" })]],
        archivo: clean(body.archivo, 80).replace(/[^\w.\- ]/g, "") || "Accesos_Imagen.pdf",
        pdfBase64: body.pdf,
      });
      if (!r.ok) return json({ error: r.error }, 502);
      await store.setJSON("ultimoCorreoListado", Date.now());
      return json({ ok: true });
    }
    return json({ error: "Tipo de correo no válido." }, 400);
  }

  // ---------- Administración ----------
  if (parts[0] === "admin") {
    if (req.method === "GET" && parts[1] === "data") {
      const personas = await loadPersonas(store);
      const { blobs } = await store.list({ prefix: "sol/" });
      const solicitudes = (await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })))).filter(Boolean);
      return json({ personas, solicitudes });
    }

    if (req.method === "POST" && parts[1] === "persona") {
      const list = await loadPersonas(store);
      const i = body.id ? list.findIndex((p) => p.id === body.id) : -1;
      const p = personaFrom(body, i >= 0 ? list[i] : {});
      if (i < 0 && p.cedula && list.some((x) => x.cedula === p.cedula)) return json({ error: "Esa identificación ya está en el listado." }, 409);
      if (!p.nombres) return json({ error: "Falta el nombre." }, 400);
      if (i >= 0) list[i] = p; else list.push(p);
      await store.setJSON("personas", list);
      return json({ ok: true, persona: p });
    }

    if (req.method === "DELETE" && parts[1] === "persona" && parts[2]) {
      const list = await loadPersonas(store);
      await store.setJSON("personas", list.filter((p) => p.id !== parts[2]));
      return json({ ok: true });
    }

    if (req.method === "POST" && parts[1] === "solicitud" && parts[2]) {
      const key = "sol/" + parts[2];
      const s = await store.get(key, { type: "json" });
      if (!s) return json({ error: "La solicitud ya no existe." }, 404);
      if (body.estado === "eliminar") { await store.delete(key); return json({ ok: true }); }
      const estado = body.estado === "aprobada" ? "aprobada" : "rechazada";
      if (estado === "aprobada") {
        const list = await loadPersonas(store);
        const i = list.findIndex((p) => p.cedula && p.cedula === s.cedula);
        if (i >= 0) list[i] = { ...list[i], acceso: "✓" };
        else list.push(personaFrom({ cedula: s.cedula, apellidos: s.apellidos, nombres: s.nombres, departamento: s.departamento, acceso: "✓", obs: "Aprobado por formulario · " + s.correo }));
        await store.setJSON("personas", list);
      }
      await store.setJSON(key, { ...s, estado, revisada: Date.now() });
      return json({ ok: true });
    }
  }

  return json({ error: "Ruta no encontrada." }, 404);
};

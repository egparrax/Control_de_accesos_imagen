// API del Control de Accesos – Área de Imagen (Clínica Medilab)
// Rutas públicas:   POST /api/solicitudes
// Rutas de admin:   GET  /api/admin/data
//                   POST /api/admin/persona          (crear o actualizar una persona)
//                   DELETE /api/admin/persona/:id
//                   POST /api/admin/solicitud/:id    (aprobar / rechazar)
// La clave de administrador se define en Netlify como variable de entorno ADMIN_PASSWORD.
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

function isAdmin(req) {
  const pass = (globalThis.Netlify?.env?.get?.("ADMIN_PASSWORD")) ?? process.env.ADMIN_PASSWORD;
  if (!pass) return { ok: false, why: "Falta configurar la variable ADMIN_PASSWORD en Netlify." };
  const given = req.headers.get("x-admin-key") || "";
  return given === pass ? { ok: true } : { ok: false, why: "Contraseña incorrecta." };
}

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

  // ---------- Administración ----------
  if (parts[0] === "admin") {
    const a = isAdmin(req);
    if (!a.ok) return json({ error: a.why }, 401);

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

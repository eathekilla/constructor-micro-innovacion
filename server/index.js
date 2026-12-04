import express from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { q, migrate, limpiarCaducados } from './db.js';
import { iaConfigurada, entradaIA, claveIA, recomendacionesManana } from './ia.js';
import { driveConfigurado, asegurarCarpeta, carpetaExiste, subirPdf, probarDrive } from './drive.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, '..', 'dist');
const PROD = process.env.NODE_ENV === 'production' || !!process.env.RAILWAY_ENVIRONMENT;
const PORT = Number(process.env.PORT || 3000);
const SESION_DIAS = Number(process.env.SESSION_DAYS || 365);
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET) console.warn('[app] Falta SESSION_SECRET: las sesiones de admin se perderán al reiniciar.');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(cookieParser());
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  next();
});

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const aleatorio = () => crypto.randomBytes(32).toString('base64url');
const cookieOpts = (maxAgeMs) => ({ httpOnly: true, secure: PROD, sameSite: 'lax', path: '/', maxAge: maxAgeMs });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// --- Límite simple de solicitudes (en memoria) ---
const golpes = new Map();
function limitar(clave, max, ventanaMs) {
  const ahora = Date.now();
  const arr = (golpes.get(clave) || []).filter((t) => ahora - t < ventanaMs);
  arr.push(ahora);
  golpes.set(clave, arr);
  return arr.length > max;
}
setInterval(() => { const a = Date.now(); for (const [k, v] of golpes) if (!v.some((t) => a - t < 3600e3)) golpes.delete(k); }, 600e3).unref();

// --- Sesión de participante ---
async function usuarioDeSesion(req) {
  const c = req.cookies?.cemi_s;
  if (!c) return null;
  const r = await q(
    `SELECT u.id, u.email, u.drive_folder_id FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
     WHERE s.hash = $1 AND s.expira > now()`, [sha(c)]);
  return r.rows[0] || null;
}
const requiereUsuario = async (req, res, next) => {
  try {
    const u = await usuarioDeSesion(req);
    if (!u) return res.status(401).json({ error: 'no-autenticado' });
    req.usuario = u;
    next();
  } catch (e) { next(e); }
};

// Acceso abierto: si el navegador aún no tiene ficha, se crea un participante
// anónimo con su cookie la primera vez que guarda algo.
async function usuarioOCrear(req, res) {
  const u = await usuarioDeSesion(req);
  if (u) return u;
  if (limitar('nuevo:' + req.ip, 60, 3600e3)) { const e = new Error('Demasiadas fichas nuevas desde esta conexión. Intenta más tarde.'); e.status = 429; e.expose = true; throw e; }
  const n = await q('INSERT INTO usuarios (ultimo_acceso) VALUES (now()) RETURNING id, email, drive_folder_id');
  const s = aleatorio();
  await q(`INSERT INTO sesiones (hash, usuario_id, expira) VALUES ($1, $2, now() + ($3 || ' days')::interval)`, [sha(s), n.rows[0].id, String(SESION_DIAS)]);
  res.cookie('cemi_s', s, cookieOpts(SESION_DIAS * 864e5));
  return n.rows[0];
}

// --- Sesión de admin (cookie firmada) ---
const firmar = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
function adminOk(req) {
  const c = req.cookies?.cemi_admin;
  if (!c) return false;
  const [exp, sig] = String(c).split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const esperado = firmar('admin:' + exp);
  return sig.length === esperado.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(esperado));
}
const requiereAdmin = (req, res, next) => adminOk(req) ? next() : res.status(401).json({ error: 'no-autorizado' });

// ====================== Rutas ======================
app.get('/health', async (req, res) => {
  try { await q('SELECT 1'); res.json({ ok: true }); } catch { res.status(500).json({ ok: false }); }
});

// "Limpiar todo": suelta la ficha actual (queda guardada) y la próxima edición crea una nueva.
app.post('/api/ficha/nueva', async (req, res, next) => {
  try {
    const c = req.cookies?.cemi_s;
    if (c) await q('DELETE FROM sesiones WHERE hash = $1', [sha(c)]);
    res.clearCookie('cemi_s', { path: '/' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

app.get('/api/yo', (req, res) => res.json({ drive: driveConfigurado(), ia: iaConfigurada() }));

// Ficha (estado completo del constructor)
app.get('/api/ficha', async (req, res, next) => {
  try {
    const u = await usuarioDeSesion(req);
    if (!u) return res.json({ datos: null });
    await q('UPDATE usuarios SET ultimo_acceso = now() WHERE id = $1', [u.id]);
    const r = await q('SELECT datos, actualizado FROM fichas WHERE usuario_id = $1', [u.id]);
    res.json(r.rows[0] || { datos: null });
  } catch (e) { next(e); }
});

const num = (x, max = 1e13) => { const n = Number(x); return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0; };
const corto = (x, n = 300) => (x == null ? null : String(x).slice(0, n));

app.put('/api/ficha', express.json({ limit: '1mb' }), async (req, res, next) => {
  try {
    req.usuario = await usuarioOCrear(req, res);
    const datos = req.body?.datos;
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return res.status(400).json({ error: 'datos inválidos' });
    const m = req.body?.resumen || {};
    const sem = ['verde', 'amarillo', 'rojo'].includes(m.semaforo) ? m.semaforo : null;
    const r = await q(`INSERT INTO fichas (usuario_id, datos, empresa, codigo, correo, avance, semaforo, total_costo, total_dias, actualizado)
      VALUES ($1, $2, $3, $4, $9, $5, $6, $7, $8, now())
      ON CONFLICT (usuario_id) DO UPDATE SET datos = EXCLUDED.datos, empresa = EXCLUDED.empresa, codigo = EXCLUDED.codigo, correo = EXCLUDED.correo,
        avance = EXCLUDED.avance, semaforo = EXCLUDED.semaforo, total_costo = EXCLUDED.total_costo, total_dias = EXCLUDED.total_dias, actualizado = now()
      RETURNING actualizado`,
      [req.usuario.id, datos, corto(m.empresa), corto(m.codigo, 100), Math.round(num(m.avance, 100)), sem, num(m.totalCosto), Math.round(num(m.totalDias, 1e6)), corto(m.correo, 254)]);
    res.json({ ok: true, actualizado: r.rows[0].actualizado });
  } catch (e) { next(e); }
});

// Recomendaciones con IA para "¿Qué puedes hacer desde mañana?" (se guardan para no repetir la llamada)
const enCurso = new Map();
app.post('/api/ia/manana', express.json({ limit: '1mb' }), async (req, res, next) => {
  try {
    if (!iaConfigurada()) return res.status(503).json({ error: 'ia-no-configurada' });
    const datos = req.body?.datos;
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return res.status(400).json({ error: 'datos inválidos' });
    const u = await usuarioDeSesion(req);
    const entrada = entradaIA(datos);
    const clave = claveIA(entrada);
    if (u) {
      const r = await q('SELECT ia_manana FROM fichas WHERE usuario_id = $1 AND ia_clave = $2', [u.id, clave]);
      if (r.rows[0]?.ia_manana) return res.json({ acciones: r.rows[0].ia_manana, cache: true });
    }
    if (limitar('ia:' + req.ip, 30, 3600e3) || (u && limitar('iau:' + u.id, 12, 3600e3)))
      return res.status(429).json({ error: 'Demasiadas solicitudes de recomendaciones. Intenta más tarde.' });
    if (!enCurso.has(clave)) enCurso.set(clave, recomendacionesManana(entrada).finally(() => enCurso.delete(clave)));
    const acciones = await enCurso.get(clave);
    if (u) await q('UPDATE fichas SET ia_manana = $2, ia_clave = $3 WHERE usuario_id = $1', [u.id, JSON.stringify(acciones), clave]);
    res.json({ acciones });
  } catch (e) {
    console.error('[ia]', e?.status || '', e?.message || e);
    res.status(502).json({ error: 'No se pudieron generar las recomendaciones con IA.' });
  }
});

// Reportes PDF → Google Drive
const limpio = (x, n) => String(x || '').replace(/[\\/:*?"<>|\n\r]+/g, ' ').trim().slice(0, n);
const nombreCarpeta = (empresa, codigo, id) =>
  [limpio(empresa, 80) || 'Sin nombre de empresa', limpio(codigo, 40), 'ficha ' + id].filter(Boolean).join(' — ');

app.post('/api/reportes', requiereUsuario, express.raw({ type: 'application/pdf', limit: '15mb' }), async (req, res, next) => {
  try {
    if (!driveConfigurado()) return res.status(503).json({ error: 'El guardado en Drive aún no está configurado.' });
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length < 8 || buf.subarray(0, 5).toString() !== '%PDF-') return res.status(400).json({ error: 'El archivo no es un PDF.' });
    if (limitar('pdf:' + req.usuario.id, 30, 3600e3)) return res.status(429).json({ error: 'Demasiados reportes en poco tiempo. Intenta más tarde.' });
    const f = await q('SELECT empresa, codigo FROM fichas WHERE usuario_id = $1', [req.usuario.id]);
    const { empresa, codigo } = f.rows[0] || {};
    let carpeta = req.usuario.drive_folder_id;
    if (!carpeta || !(await carpetaExiste(carpeta))) {
      carpeta = await asegurarCarpeta(nombreCarpeta(empresa, codigo, req.usuario.id));
      await q('UPDATE usuarios SET drive_folder_id = $1 WHERE id = $2', [carpeta, req.usuario.id]);
    }
    const sello = new Date().toLocaleString('sv-SE', { timeZone: process.env.TZ_REPORTES || 'America/Bogota' }).replace(/[: ]/g, (c) => c === ' ' ? '_' : '-');
    const base = String(empresa || 'ficha').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'ficha';
    const nombre = `Reporte-micro-innovacion_${base}${codigo ? '_' + String(codigo).replace(/[^\p{L}\p{N}-]+/gu, '') : ''}_${sello}.pdf`;
    const up = await subirPdf(carpeta, nombre, buf);
    await q('INSERT INTO reportes (usuario_id, nombre, drive_file_id, drive_link, bytes) VALUES ($1, $2, $3, $4, $5)', [req.usuario.id, nombre, up.id, up.link, buf.length]);
    res.json({ ok: true, nombre });
  } catch (e) { next(e); }
});

// ====================== Admin ======================
app.post('/api/admin/entrar', express.json({ limit: '4kb' }), (req, res) => {
  const pass = process.env.ADMIN_PASSWORD || '';
  if (!pass) return res.status(503).json({ error: 'Falta configurar ADMIN_PASSWORD.' });
  if (limitar('adm:' + req.ip, 10, 900e3)) return res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos.' });
  const dado = String(req.body?.password || '');
  const a = Buffer.from(sha(dado)), b = Buffer.from(sha(pass));
  if (!crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Contraseña incorrecta.' });
  const exp = String(Date.now() + 12 * 3600e3);
  res.cookie('cemi_admin', exp + '.' + firmar('admin:' + exp), { ...cookieOpts(12 * 3600e3), sameSite: 'strict' });
  res.json({ ok: true });
});
app.post('/api/admin/salir', (req, res) => { res.clearCookie('cemi_admin', { path: '/' }); res.json({ ok: true }); });

app.get('/api/admin/estado', requiereAdmin, async (req, res) => {
  const est = { db: false, drive: false, driveError: null, ia: iaConfigurada() };
  try { await q('SELECT 1'); est.db = true; } catch {}
  if (driveConfigurado()) {
    try { const d = await probarDrive(); est.drive = true; est.driveCarpeta = d.name; est.unidadCompartida = !!d.driveId; est.driveCuenta = d.cuenta; }
    catch (e) { est.driveError = e.message; }
  } else est.driveError = 'Faltan las credenciales de Google y/o DRIVE_FOLDER_ID';
  res.json(est);
});

const SQL_LISTA = `SELECT u.id, u.email, u.creado, u.ultimo_acceso, u.drive_folder_id,
  f.empresa, f.codigo, f.correo, f.avance, f.semaforo, f.total_costo, f.total_dias, f.actualizado,
  (SELECT count(*) FROM reportes r WHERE r.usuario_id = u.id)::int AS n_reportes,
  (SELECT r.drive_link FROM reportes r WHERE r.usuario_id = u.id ORDER BY r.creado DESC LIMIT 1) AS ultimo_reporte
  FROM usuarios u JOIN fichas f ON f.usuario_id = u.id ORDER BY f.actualizado DESC`;

app.get('/api/admin/fichas', requiereAdmin, async (req, res, next) => {
  try { res.json((await q(SQL_LISTA)).rows); } catch (e) { next(e); }
});

app.get('/api/admin/fichas/:id', requiereAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const u = await q('SELECT id, email, drive_folder_id FROM usuarios WHERE id = $1', [id]);
    if (!u.rows.length) return res.status(404).json({ error: 'no existe' });
    const f = await q('SELECT * FROM fichas WHERE usuario_id = $1', [id]);
    const r = await q('SELECT nombre, drive_link, creado FROM reportes WHERE usuario_id = $1 ORDER BY creado DESC', [id]);
    res.json({ usuario: u.rows[0], ficha: f.rows[0] || null, reportes: r.rows });
  } catch (e) { next(e); }
});

const csvCel = (v) => {
  let s = v == null ? '' : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita inyección de fórmulas en Excel
  return '"' + s.replace(/"/g, '""') + '"';
};
app.get('/api/admin/fichas.csv', requiereAdmin, async (req, res, next) => {
  try {
    const r = await q(`SELECT u.id AS ficha, f.empresa, f.codigo, f.correo, f.avance, f.semaforo, f.total_costo, f.total_dias, f.actualizado,
      f.datos->'d'->>'reto' AS reto, f.datos->'d'->>'objetivo' AS objetivo, f.datos->'d'->>'tipo' AS tipos,
      f.datos->'d'->>'cambio' AS cambio, f.datos->'d'->>'reemplazo' AS reemplazo, f.datos->'d'->>'local' AS recurso_local,
      f.datos->'d'->>'cuidado' AS cuidado, f.datos->'d'->>'fuente' AS fuente_recursos,
      f.datos->'tareas' AS tareas, f.datos->'rubros' AS presupuesto,
      (SELECT r.drive_link FROM reportes r WHERE r.usuario_id = u.id ORDER BY r.creado DESC LIMIT 1) AS ultimo_reporte
      FROM usuarios u JOIN fichas f ON f.usuario_id = u.id ORDER BY f.actualizado DESC`);
    const cols = r.fields.map((f) => f.name);
    const csv = '﻿' + [cols.map(csvCel).join(','), ...r.rows.map((row) => cols.map((c) => csvCel(row[c])).join(','))].join('\r\n');
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="fichas-micro-innovacion-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  } catch (e) { next(e); }
});

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'admin.html')));

// ====================== Frontend ======================
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api\/).*/, (req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(DIST, 'index.html')); });
}

app.use((err, req, res, next) => {
  console.error('[error]', req.method, req.path, err);
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ error: err.expose ? err.message : 'Error interno. Intenta de nuevo.' });
});

await migrate();
setInterval(() => limpiarCaducados().catch(() => {}), 6 * 3600e3).unref();
app.listen(PORT, () => console.log(`[app] Escuchando en :${PORT}`));

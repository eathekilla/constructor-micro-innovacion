import express from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { q, migrate, limpiarCaducados } from './db.js';
import { enviarEnlace } from './mail.js';
import { driveConfigurado, asegurarCarpeta, carpetaExiste, subirPdf, probarDrive } from './drive.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, '..', 'dist');
const PROD = process.env.NODE_ENV === 'production' || !!process.env.RAILWAY_ENVIRONMENT;
const PORT = Number(process.env.PORT || 3000);
const LOGIN_TTL_MIN = Number(process.env.LOGIN_TTL_MIN || 30);
const SESION_DIAS = Number(process.env.SESSION_DAYS || 60);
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
const emailOk = (e) => typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const baseUrl = (req) => (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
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

// Pedir enlace mágico
app.post('/api/auth/solicitar', express.json({ limit: '10kb' }), async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!emailOk(email)) return res.status(400).json({ error: 'Escribe un correo válido.' });
    if (limitar('ip:' + req.ip, 20, 3600e3) || limitar('em:' + email, 5, 900e3)) {
      return res.status(429).json({ error: 'Pediste muchos enlaces. Espera unos minutos y revisa tu correo (también la carpeta de spam).' });
    }
    const token = aleatorio();
    await q(`INSERT INTO tokens_acceso (hash, email, expira) VALUES ($1, $2, now() + ($3 || ' minutes')::interval)`, [sha(token), email, String(LOGIN_TTL_MIN)]);
    const enlace = `${baseUrl(req)}/auth/entrar?t=${encodeURIComponent(token)}`;
    const r = await enviarEnlace(email, enlace);
    if (!r.ok && r.motivo === 'error-api') return res.status(502).json({ error: 'No pudimos enviar el correo. Intenta de nuevo en un momento.' });
    const resp = { ok: true };
    if (!r.ok && !PROD) resp.enlaceDev = enlace; // solo en desarrollo local sin correo configurado
    res.json(resp);
  } catch (e) { next(e); }
});

// El enlace del correo abre una página con un botón: así los antivirus/escáneres
// de correo que abren enlaces no gastan el token de un solo uso.
const paginaSimple = (titulo, cuerpo) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)}</title>
<style>body{margin:0;font:17px/1.5 system-ui,"Segoe UI",sans-serif;background:#F6F6F6;color:#141414;display:grid;place-items:center;min-height:100vh;padding:16px;box-sizing:border-box}
.c{background:#fff;border-radius:22px;max-width:440px;width:100%;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.08)}.h{background:#077040;color:#fff;padding:20px 24px;font:700 24px/1.1 Georgia,serif}.b{padding:22px 24px;display:flex;flex-direction:column;gap:14px}
button,a.btn{font:inherit;font-weight:800;border:0;border-radius:30px;min-height:50px;padding:0 22px;background:#E8522A;color:#141414;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}</style></head>
<body><div class="c"><div class="h">${esc(titulo)}</div><div class="b">${cuerpo}</div></div></body></html>`;

app.get('/auth/entrar', (req, res) => {
  const t = String(req.query.t || '');
  if (!t) return res.redirect('/');
  res.set('Cache-Control', 'no-store');
  res.send(paginaSimple('Entrar al constructor', `<p>Pulsa el botón para entrar a tu ficha de micro-innovación.</p>
  <form method="post" action="/auth/entrar"><input type="hidden" name="t" value="${esc(t)}"><button type="submit" style="width:100%">Entrar</button></form>`));
});

app.post('/auth/entrar', express.urlencoded({ extended: false, limit: '4kb' }), async (req, res, next) => {
  try {
    const t = String(req.body?.t || '');
    const r = await q(`UPDATE tokens_acceso SET usado = now() WHERE hash = $1 AND usado IS NULL AND expira > now() RETURNING email`, [sha(t)]);
    if (!r.rows.length) {
      return res.status(400).send(paginaSimple('Enlace vencido', `<p>Este enlace ya se usó o venció. Pide uno nuevo desde la página de inicio.</p><a class="btn" href="/">Ir al inicio</a>`));
    }
    const email = r.rows[0].email;
    const u = await q(`INSERT INTO usuarios (email, ultimo_acceso) VALUES ($1, now())
      ON CONFLICT (email) DO UPDATE SET ultimo_acceso = now() RETURNING id`, [email]);
    const s = aleatorio();
    await q(`INSERT INTO sesiones (hash, usuario_id, expira) VALUES ($1, $2, now() + ($3 || ' days')::interval)`, [sha(s), u.rows[0].id, String(SESION_DIAS)]);
    res.cookie('cemi_s', s, cookieOpts(SESION_DIAS * 864e5));
    res.redirect(303, '/');
  } catch (e) { next(e); }
});

app.post('/api/auth/salir', async (req, res, next) => {
  try {
    const c = req.cookies?.cemi_s;
    if (c) await q('DELETE FROM sesiones WHERE hash = $1', [sha(c)]);
    res.clearCookie('cemi_s', { path: '/' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

app.get('/api/yo', requiereUsuario, (req, res) => res.json({ email: req.usuario.email, drive: driveConfigurado() }));

// Ficha (estado completo del constructor)
app.get('/api/ficha', requiereUsuario, async (req, res, next) => {
  try {
    const r = await q('SELECT datos, actualizado FROM fichas WHERE usuario_id = $1', [req.usuario.id]);
    res.json(r.rows[0] || { datos: null });
  } catch (e) { next(e); }
});

const num = (x, max = 1e13) => { const n = Number(x); return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0; };
const corto = (x, n = 300) => (x == null ? null : String(x).slice(0, n));

app.put('/api/ficha', requiereUsuario, express.json({ limit: '1mb' }), async (req, res, next) => {
  try {
    const datos = req.body?.datos;
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return res.status(400).json({ error: 'datos inválidos' });
    const m = req.body?.resumen || {};
    const sem = ['verde', 'amarillo', 'rojo'].includes(m.semaforo) ? m.semaforo : null;
    const r = await q(`INSERT INTO fichas (usuario_id, datos, empresa, codigo, avance, semaforo, total_costo, total_dias, actualizado)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
      ON CONFLICT (usuario_id) DO UPDATE SET datos = EXCLUDED.datos, empresa = EXCLUDED.empresa, codigo = EXCLUDED.codigo,
        avance = EXCLUDED.avance, semaforo = EXCLUDED.semaforo, total_costo = EXCLUDED.total_costo, total_dias = EXCLUDED.total_dias, actualizado = now()
      RETURNING actualizado`,
      [req.usuario.id, datos, corto(m.empresa), corto(m.codigo, 100), Math.round(num(m.avance, 100)), sem, num(m.totalCosto), Math.round(num(m.totalDias, 1e6))]);
    res.json({ ok: true, actualizado: r.rows[0].actualizado });
  } catch (e) { next(e); }
});

// Reportes PDF → Google Drive
const nombreCarpeta = (empresa, email) => {
  const e = String(empresa || '').replace(/[\\/:*?"<>|\n\r]+/g, ' ').trim().slice(0, 80);
  return (e ? e + ' — ' : '') + email;
};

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
      carpeta = await asegurarCarpeta(nombreCarpeta(empresa, req.usuario.email));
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
  const est = { db: false, correo: !!(process.env.ZEPTOMAIL_TOKEN && process.env.MAIL_FROM), drive: false, driveError: null };
  try { await q('SELECT 1'); est.db = true; } catch {}
  if (driveConfigurado()) {
    try { const d = await probarDrive(); est.drive = true; est.driveCarpeta = d.name; est.unidadCompartida = !!d.driveId; est.driveCuenta = d.cuenta; }
    catch (e) { est.driveError = e.message; }
  } else est.driveError = 'Faltan GOOGLE_SERVICE_ACCOUNT_JSON y/o DRIVE_FOLDER_ID';
  res.json(est);
});

const SQL_LISTA = `SELECT u.id, u.email, u.creado, u.ultimo_acceso, u.drive_folder_id,
  f.empresa, f.codigo, f.avance, f.semaforo, f.total_costo, f.total_dias, f.actualizado,
  (SELECT count(*) FROM reportes r WHERE r.usuario_id = u.id)::int AS n_reportes,
  (SELECT r.drive_link FROM reportes r WHERE r.usuario_id = u.id ORDER BY r.creado DESC LIMIT 1) AS ultimo_reporte
  FROM usuarios u LEFT JOIN fichas f ON f.usuario_id = u.id ORDER BY COALESCE(f.actualizado, u.creado) DESC`;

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
    const r = await q(`SELECT u.email, f.empresa, f.codigo, f.avance, f.semaforo, f.total_costo, f.total_dias, f.actualizado,
      f.datos->'d'->>'reto' AS reto, f.datos->'d'->>'objetivo' AS objetivo, f.datos->'d'->>'tipo' AS tipos,
      f.datos->'d'->>'cambio' AS cambio, f.datos->'d'->>'reemplazo' AS reemplazo, f.datos->'d'->>'local' AS recurso_local,
      f.datos->'d'->>'cuidado' AS cuidado, f.datos->'d'->>'fuente' AS fuente_recursos,
      f.datos->'tareas' AS tareas, f.datos->'rubros' AS presupuesto,
      (SELECT r.drive_link FROM reportes r WHERE r.usuario_id = u.id ORDER BY r.creado DESC LIMIT 1) AS ultimo_reporte
      FROM usuarios u LEFT JOIN fichas f ON f.usuario_id = u.id ORDER BY f.actualizado DESC NULLS LAST`);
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

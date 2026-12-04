// Subida de reportes PDF a una carpeta dentro de una Unidad compartida de Google Drive,
// con una cuenta de servicio. La cuenta de servicio debe ser miembro de la Unidad
// compartida (rol "Administrador de contenido" o superior).
import { drive as driveApi, auth as gauth } from '@googleapis/drive';
import { Readable } from 'node:stream';

let cliente = null;

function credenciales() {
  let raw = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return null;
  // Acepta: JSON tal cual, JSON entre comillas / escapado dos veces, o base64.
  if (/^['`]/.test(raw) && raw.endsWith(raw[0])) raw = raw.slice(1, -1).trim();
  if (!raw.startsWith('{') && !raw.startsWith('"')) {
    const dec = Buffer.from(raw, 'base64').toString('utf8').trim();
    if (dec.startsWith('{')) raw = dec;
  }
  let c;
  try { c = JSON.parse(raw); } catch (e) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON no es un JSON válido (' + e.message + '). Pega el contenido completo del archivo .json descargado.');
  }
  for (let i = 0; i < 2 && typeof c === 'string'; i++) c = JSON.parse(c);
  if (!c || typeof c !== 'object') throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON no contiene un objeto JSON.');
  if (c.web || c.installed) {
    throw new Error('Pegaste la credencial de un "ID de cliente OAuth", no la clave de una cuenta de servicio. En Google Cloud ve a IAM → Cuentas de servicio → (tu cuenta) → Claves → Agregar clave → JSON, y pega ese archivo.');
  }
  if (!c.client_email || !c.private_key) {
    throw new Error('El JSON no parece una clave de cuenta de servicio. Campos recibidos: ' + (Object.keys(c).join(', ') || 'ninguno') + '. Se esperan "type": "service_account", "client_email" y "private_key".');
  }
  c.private_key = c.private_key.replace(/\\n/g, '\n');
  return c;
}

export function driveConfigurado() {
  return !!(process.env.GOOGLE_SERVICE_ACCOUNT_JSON && process.env.DRIVE_FOLDER_ID);
}

function getDrive() {
  if (cliente) return cliente;
  const credentials = credenciales();
  if (!credentials) throw new Error('Falta GOOGLE_SERVICE_ACCOUNT_JSON');
  const auth = new gauth.GoogleAuth({ credentials, scopes: ['https://www.googleapis.com/auth/drive'] });
  cliente = driveApi({ version: 'v3', auth });
  return cliente;
}

const ALL = { supportsAllDrives: true };
const escQ = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

export async function asegurarCarpeta(nombre, padre = process.env.DRIVE_FOLDER_ID) {
  const d = getDrive();
  const r = await d.files.list({
    q: `'${escQ(padre)}' in parents and name = '${escQ(nombre)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id,name)', includeItemsFromAllDrives: true, ...ALL, pageSize: 1
  });
  if (r.data.files?.length) return r.data.files[0].id;
  const c = await d.files.create({
    requestBody: { name: nombre, mimeType: 'application/vnd.google-apps.folder', parents: [padre] },
    fields: 'id', ...ALL
  });
  return c.data.id;
}

export async function carpetaExiste(id) {
  try {
    const r = await getDrive().files.get({ fileId: id, fields: 'id,trashed', ...ALL });
    return !r.data.trashed;
  } catch { return false; }
}

export async function subirPdf(carpetaId, nombre, buffer) {
  const r = await getDrive().files.create({
    requestBody: { name: nombre, parents: [carpetaId], mimeType: 'application/pdf' },
    media: { mimeType: 'application/pdf', body: Readable.from(buffer) },
    fields: 'id,webViewLink', ...ALL
  });
  return { id: r.data.id, link: r.data.webViewLink };
}

export async function probarDrive() {
  const cuenta = credenciales().client_email;
  try {
    const r = await getDrive().files.get({ fileId: process.env.DRIVE_FOLDER_ID.trim(), fields: 'id,name,driveId', ...ALL });
    return { ...r.data, cuenta };
  } catch (e) {
    const code = e.code || e.status;
    if (code === 404) throw new Error(`La cuenta de servicio ${cuenta} no ve la carpeta DRIVE_FOLDER_ID. Agrégala como miembro (Administrador de contenido) de la Unidad compartida y revisa el ID.`);
    if (code === 403 && /has not been used|disabled/i.test(e.message)) throw new Error('La Google Drive API no está habilitada en el proyecto de Google Cloud de la cuenta de servicio.');
    throw e;
  }
}

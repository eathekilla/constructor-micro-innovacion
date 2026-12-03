// Subida de reportes PDF a una carpeta dentro de una Unidad compartida de Google Drive,
// con una cuenta de servicio. La cuenta de servicio debe ser miembro de la Unidad
// compartida (rol "Administrador de contenido" o superior).
import { drive as driveApi, auth as gauth } from '@googleapis/drive';
import { Readable } from 'node:stream';

let cliente = null;

function credenciales() {
  let raw = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return null;
  if (!raw.startsWith('{')) raw = Buffer.from(raw, 'base64').toString('utf8'); // permite pegarlo en base64
  const c = JSON.parse(raw);
  if (c.private_key) c.private_key = c.private_key.replace(/\\n/g, '\n');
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
  const r = await getDrive().files.get({ fileId: process.env.DRIVE_FOLDER_ID, fields: 'id,name,driveId', ...ALL });
  return r.data;
}

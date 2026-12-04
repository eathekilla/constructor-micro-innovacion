import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) console.warn('[db] Falta DATABASE_URL');

export const pool = new pg.Pool({
  connectionString: url,
  ssl: /sslmode=require/.test(url || '') ? { rejectUnauthorized: false } : undefined,
  max: 10
});

export const q = (text, params) => pool.query(text, params);

export async function migrate() {
  await q(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE,
      drive_folder_id TEXT,
      creado TIMESTAMPTZ NOT NULL DEFAULT now(),
      ultimo_acceso TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS tokens_acceso (
      hash TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      expira TIMESTAMPTZ NOT NULL,
      usado TIMESTAMPTZ,
      creado TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS sesiones (
      hash TEXT PRIMARY KEY,
      usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      expira TIMESTAMPTZ NOT NULL,
      creado TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS fichas (
      usuario_id INT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
      datos JSONB NOT NULL DEFAULT '{}'::jsonb,
      empresa TEXT,
      codigo TEXT,
      avance INT NOT NULL DEFAULT 0,
      semaforo TEXT,
      total_costo NUMERIC NOT NULL DEFAULT 0,
      total_dias INT NOT NULL DEFAULT 0,
      actualizado TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS reportes (
      id SERIAL PRIMARY KEY,
      usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      nombre TEXT NOT NULL,
      drive_file_id TEXT,
      drive_link TEXT,
      bytes INT,
      creado TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    ALTER TABLE usuarios ALTER COLUMN email DROP NOT NULL;
    ALTER TABLE fichas ADD COLUMN IF NOT EXISTS correo TEXT;
    ALTER TABLE fichas ADD COLUMN IF NOT EXISTS ia_manana JSONB;
    ALTER TABLE fichas ADD COLUMN IF NOT EXISTS ia_clave TEXT;
    CREATE INDEX IF NOT EXISTS reportes_usuario_idx ON reportes(usuario_id, creado DESC);
  `);
}

export async function limpiarCaducados() {
  await q(`DELETE FROM tokens_acceso WHERE expira < now() - interval '1 day'`);
  await q(`DELETE FROM sesiones WHERE expira < now()`);
}

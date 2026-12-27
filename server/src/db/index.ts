import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import pg from 'pg';
import { config } from '../config.js';
import { normalizeMediaPath } from '../utils/pathUtils.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.databaseUrl,
});

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(pin, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export async function runMigrations(): Promise<void> {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const migrationsDir = path.join(__dirname, 'migrations');
  const files = (await fs.readdir(migrationsDir))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    for (const file of files) {
      const existing = await client.query(
        'SELECT 1 FROM schema_migrations WHERE version = $1',
        [file]
      );
      if ((existing.rowCount ?? 0) > 0) {
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`[DB] Applied migration: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    client.release();
  }
}

interface SeedProfileInput {
  id?: string;
  name: string;
  pin?: string | null;
  pin_hash?: string | null;
  pinHash?: string | null;
  is_admin?: boolean;
  isAdmin?: boolean;
  allowed_paths?: string[];
  allowedPaths?: string[];
}

export async function seedInitialProfiles(): Promise<void> {
  const countRes = await pool.query<{ count: string }>('SELECT COUNT(*) AS count FROM profiles');
  const count = Number(countRes.rows[0]?.count ?? 0);

  const stateRes = await pool.query<{ value: string }>(
    `SELECT value FROM app_state WHERE key = 'profile_update_index'`
  );
  const storedRaw = stateRes.rows[0]?.value;
  const lastIndex = storedRaw !== undefined && Number.isFinite(Number(storedRaw))
    ? Math.trunc(Number(storedRaw))
    : 0;
  const targetIndex = config.profileUpdateIndex;

  if (count > 0 && targetIndex <= lastIndex) {
    return;
  }

  let seeds: SeedProfileInput[] = [];
  if (config.initialProfilesJson.trim()) {
    try {
      const parsed = JSON.parse(config.initialProfilesJson);
      if (Array.isArray(parsed)) {
        seeds = parsed;
      }
    } catch (err) {
      console.error('[DB] Failed to parse INITIAL_PROFILES_JSON, falling back to default profile:', err);
    }
  }

  if (seeds.length === 0) {
    seeds = [
      {
        id: 'default',
        name: 'Household',
        pin: null,
        isAdmin: true,
        allowedPaths: [config.mediaDir],
      },
    ];
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const keptIds: string[] = [];

    for (const item of seeds) {
      const id =
        item.id?.trim() ||
        item.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') ||
        crypto.randomUUID();
      keptIds.push(id);

      const pinHash =
        item.pin_hash ||
        item.pinHash ||
        (item.pin ? hashPin(String(item.pin)) : null);
      const isAdmin = Boolean(item.is_admin ?? item.isAdmin ?? false);
      const rawPaths = item.allowed_paths ?? item.allowedPaths ?? [config.mediaDir];
      const allowedPaths = rawPaths.map((p) => normalizeMediaPath(p));

      await client.query(
        `INSERT INTO profiles (id, name, pin_hash, is_admin, allowed_paths, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           pin_hash = EXCLUDED.pin_hash,
           is_admin = EXCLUDED.is_admin,
           allowed_paths = EXCLUDED.allowed_paths,
           updated_at = NOW()`,
        [id, item.name, pinHash, isAdmin, JSON.stringify(allowedPaths)]
      );
    }

    await client.query(
      'DELETE FROM profiles WHERE NOT (id = ANY($1::text[]))',
      [keptIds]
    );

    await client.query(
      `INSERT INTO app_state (key, value, updated_at)
       VALUES ('profile_update_index', $1, NOW())
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         updated_at = NOW()`,
      [String(Math.max(targetIndex, lastIndex))]
    );

    await client.query('COMMIT');
    console.log(
      `[DB] Synced ${seeds.length} profile(s) (PROFILE_UPDATE_INDEX: ${lastIndex} -> ${Math.max(targetIndex, lastIndex)}).`
    );
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

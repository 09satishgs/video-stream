import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { pool, verifyPin } from '../db/index.js';
import { isPathAllowed, normalizeMediaPath } from '../utils/pathUtils.js';

export interface PublicProfile {
  id: string;
  name: string;
  hasPin: boolean;
  isAdmin: boolean;
}

export interface AuthenticatedProfile {
  id: string;
  name: string;
  isAdmin: boolean;
  allowedPaths: string[];
}

declare global {
  namespace Express {
    interface Request {
      profile?: AuthenticatedProfile;
      sessionToken?: string;
    }
  }
}

interface ProfileRow {
  id: string;
  name: string;
  pin_hash: string | null;
  is_admin: boolean;
  allowed_paths: string[];
}

function normalizeAllowedPaths(rawPaths: unknown): string[] {
  return Array.isArray(rawPaths)
    ? rawPaths.map((p) => normalizeMediaPath(String(p)))
    : [config.mediaDir];
}

export class AuthService {
  static hashToken(rawToken: string): string {
    return crypto
      .createHmac('sha256', config.sessionSecret)
      .update(rawToken)
      .digest('hex');
  }

  static async listPublicProfiles(): Promise<PublicProfile[]> {
    const res = await pool.query<ProfileRow>(
      'SELECT id, name, pin_hash, is_admin FROM profiles ORDER BY is_admin DESC, name ASC'
    );
    return res.rows.map((row) => ({
      id: row.id,
      name: row.name,
      hasPin: Boolean(row.pin_hash),
      isAdmin: row.is_admin,
    }));
  }

  static async login(
    profileId: string,
    pin: string | undefined,
    deviceLabel?: string
  ): Promise<{ token: string; profile: AuthenticatedProfile } | { error: string; status: number }> {
    const res = await pool.query<ProfileRow>(
      'SELECT id, name, pin_hash, is_admin, allowed_paths FROM profiles WHERE id = $1',
      [profileId]
    );
    const row = res.rows[0];
    if (!row) {
      return { error: 'Profile not found', status: 404 };
    }

    if (row.pin_hash) {
      if (!pin || !verifyPin(String(pin), row.pin_hash)) {
        return { error: 'Invalid PIN', status: 401 };
      }
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = AuthService.hashToken(rawToken);
    const sessionId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000);

    await pool.query(
      `INSERT INTO sessions (id, profile_id, token_hash, device_label, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [sessionId, row.id, tokenHash, deviceLabel || null, expiresAt]
    );

    const allowedPaths = normalizeAllowedPaths(row.allowed_paths);

    return {
      token: rawToken,
      profile: {
        id: row.id,
        name: row.name,
        isAdmin: row.is_admin,
        allowedPaths,
      },
    };
  }

  static async logout(rawToken: string): Promise<void> {
    const tokenHash = AuthService.hashToken(rawToken);
    await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
  }

  static async verifyToken(rawToken: string): Promise<AuthenticatedProfile | null> {
    const tokenHash = AuthService.hashToken(rawToken);
    const res = await pool.query<ProfileRow>(
      `SELECT p.id, p.name, p.is_admin, p.allowed_paths
       FROM sessions s
       JOIN profiles p ON p.id = s.profile_id
       WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
      [tokenHash]
    );
    const row = res.rows[0];
    if (!row) {
      return null;
    }

    const allowedPaths = normalizeAllowedPaths(row.allowed_paths);

    return {
      id: row.id,
      name: row.name,
      isAdmin: row.is_admin,
      allowedPaths,
    };
  }

  static extractToken(req: Request): string | null {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    const queryToken = req.query.token;
    if (typeof queryToken === 'string' && queryToken.trim()) {
      return queryToken.trim();
    }
    return null;
  }

  static requireAuth = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const token = AuthService.extractToken(req);
      if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const profile = await AuthService.verifyToken(token);
      if (!profile) {
        res.status(401).json({ error: 'Invalid or expired session' });
        return;
      }
      req.profile = profile;
      req.sessionToken = token;
      next();
    } catch (err) {
      next(err);
    }
  };

  static isPathAllowed(requestedPath: string, allowedPaths: string[]): boolean {
    return isPathAllowed(requestedPath, allowedPaths);
  }
}

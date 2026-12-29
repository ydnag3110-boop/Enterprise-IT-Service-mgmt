import crypto from 'node:crypto';
import { db } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || crypto.createHash('sha256').update('nexusdesk-enterprise-itsm-secret-v1-key').digest('hex');

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function base64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function signToken(payload, expiresInSeconds = 60 * 60 * 24) {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64url(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds }));
  const sig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function getUserById(id) {
  return db.prepare(`
    SELECT u.id, u.employee_id, u.name, u.email, u.role_code, r.name AS role_name,
           u.department_id, d.name AS department_name,
           u.location_id, l.name AS location_name,
           u.job_title, u.phone, u.avatar_color, u.availability,
           u.is_active, u.mfa_enabled, u.last_login_at, u.created_at
    FROM users u
    LEFT JOIN roles r ON r.code = u.role_code
    LEFT JOIN departments d ON d.id = u.department_id
    LEFT JOIN locations l ON l.id = u.location_id
    WHERE u.id = ?
  `).get(id);
}

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : (req.query.token || null);
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const user = getUserById(payload.sub);
  if (!user || !user.is_active) {
    return res.status(401).json({ error: 'Account inactive or not found' });
  }
  req.user = user;
  next();
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role_code)) {
      return res.status(403).json({
        error: `Forbidden: requires role in [${allowedRoles.join(', ')}]`,
      });
    }
    next();
  };
}

export const STAFF_ROLES = ['agent_l1', 'engineer_l2', 'it_manager', 'admin'];
export const MANAGER_ROLES = ['it_manager', 'approver', 'admin'];
export const ADMIN_ROLES = ['it_manager', 'admin'];

export function isStaff(user) {
  return STAFF_ROLES.includes(user?.role_code);
}

export function isManager(user) {
  return MANAGER_ROLES.includes(user?.role_code);
}

export function isAdmin(user) {
  return user?.role_code === 'admin';
}

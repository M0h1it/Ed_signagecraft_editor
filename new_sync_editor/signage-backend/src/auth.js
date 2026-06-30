const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const pool = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

// ---- token / code helpers ----
function signUserToken(user) {
  return jwt.sign({ uid: user.id, email: user.email }, JWT_SECRET, {
    expiresIn: '30d',
  });
}

function newDeviceToken() {
  return crypto.randomBytes(32).toString('hex');
}

function newPairingCode() {
  // 6-digit numeric code, easy to read off a screen
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

// ---- middleware ----
// Dashboard auth: expects "Authorization: Bearer <jwt>"
async function requireUser(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'missing token' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = { id: payload.uid, email: payload.email };
    next();
  } catch {
    res.status(401).json({ error: 'invalid token' });
  }
}

// Device auth: expects "X-Device-Token: <token>"
async function requireDevice(req, res, next) {
  const token = req.headers['x-device-token'];
  if (!token) return res.status(401).json({ error: 'missing device token' });
  const [rows] = await pool.query('SELECT * FROM devices WHERE api_token = ?', [
    token,
  ]);
  if (!rows.length) return res.status(401).json({ error: 'unknown device' });
  req.device = rows[0];
  next();
}

module.exports = {
  JWT_SECRET,
  signUserToken,
  newDeviceToken,
  newPairingCode,
  requireUser,
  requireDevice,
};

import express from 'express';
import cors from 'cors';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const scrypt = promisify(scryptCallback);
const PORT = Number(process.env.PORT || 3333);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const databasePath = process.env.DATABASE_PATH || path.join(__dirname, 'taskly.sqlite');
fs.mkdirSync(path.dirname(databasePath), { recursive: true });
const db = new DatabaseSync(databasePath);
db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('customer','worker')),
    phone TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS worker_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    available INTEGER NOT NULL DEFAULT 1, radius_km REAL NOT NULL DEFAULT 5,
    latitude REAL NOT NULL DEFAULT 60.1608, longitude REAL NOT NULL DEFAULT 24.7387,
    skills TEXT NOT NULL DEFAULT '[]'
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL,
    area TEXT NOT NULL DEFAULT 'Matinkylä', latitude REAL NOT NULL, longitude REAL NOT NULL,
    price REAL NOT NULL CHECK(price > 0), scheduled_at TEXT NOT NULL,
    estimated_duration TEXT NOT NULL, address TEXT NOT NULL DEFAULT 'Matinkylä', status TEXT NOT NULL DEFAULT 'open'
      CHECK(status IN ('open','assigned','completed','cancelled')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL REFERENCES jobs(id),
    worker_id INTEGER NOT NULL REFERENCES users(id), status TEXT NOT NULL
      CHECK(status IN ('accepted','rejected','completed','cancelled')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(job_id, worker_id)
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL, message TEXT NOT NULL, job_id INTEGER REFERENCES jobs(id),
    booking_id INTEGER REFERENCES bookings(id), is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS push_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expo_push_token TEXT NOT NULL UNIQUE,
    platform TEXT NOT NULL CHECK(platform IN ('ios','android')),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    reviewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reviewee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
    comment TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK(reviewer_id != reviewee_id),
    UNIQUE(booking_id, reviewer_id)
  );
  CREATE INDEX IF NOT EXISTS ratings_reviewee_idx ON ratings(reviewee_id, created_at DESC);
`);
const jobColumns = db.prepare('PRAGMA table_info(jobs)').all().map(row => row.name);
if (!jobColumns.includes('address')) db.exec("ALTER TABLE jobs ADD COLUMN address TEXT NOT NULL DEFAULT 'Matinkylä'");
db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=5000;');

const CENTER = { latitude: 60.1608, longitude: 24.7387 };
const SERVICE_RADIUS_KM = 5;
const distanceKm = (aLat, aLng, bLat, bLng) => {
  const rad = n => n * Math.PI / 180;
  const dLat = rad(bLat - aLat), dLng = rad(bLng - aLng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};
const allowedPoint = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && distanceKm(CENTER.latitude, CENTER.longitude, lat, lng) <= SERVICE_RADIUS_KM;
const hashToken = token => createHash('sha256').update(token).digest('hex');
const publicUser = user => ({ id: user.id, name: user.name, email: user.email, role: user.role, phone: user.phone || '' });
function ratingSummary(userId) {
  return db.prepare('SELECT ROUND(AVG(stars),1) AS average, COUNT(*) AS count FROM ratings WHERE reviewee_id=?').get(userId);
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64);
  return `${salt.toString('hex')}:${derived.toString('hex')}`;
}
async function verifyPassword(password, stored) {
  const [saltHex, hashHex] = stored.split(':');
  if (!saltHex || !hashHex) return false;
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), 64);
  const expected = Buffer.from(hashHex, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
function issueSession(userId) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000;
  db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(hashToken(token), userId, expiresAt);
  return { token, expiresAt };
}
function auth(req, res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Please log in to continue.' });
  const row = db.prepare(`SELECT u.*, s.token_hash FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?`).get(hashToken(token), Date.now());
  if (!row) return res.status(401).json({ error: 'Your session expired. Please log in again.' });
  req.user = row;
  req.tokenHash = row.token_hash;
  next();
}
const role = expected => (req, res, next) => req.user.role === expected ? next() : res.status(403).json({ error: `This action is for ${expected}s.` });
function notify(userId, type, message, jobId = null, bookingId = null) {
  db.prepare('INSERT INTO notifications(user_id,type,message,job_id,booking_id) VALUES(?,?,?,?,?)').run(userId, type, message, jobId, bookingId);
  const title = type === 'new_job' ? 'Taskly · Nearby task'
    : type === 'booking_accepted' ? 'Taskly · Task accepted'
    : type === 'job_completed' ? 'Taskly · Task completed'
    : 'Taskly · Booking update';
  void sendPush(userId, title, message, { type, jobId, bookingId });
}
async function sendPush(userId, title, body, data) {
  const devices = db.prepare('SELECT id,expo_push_token FROM push_tokens WHERE user_id=?').all(userId);
  if (!devices.length) return;
  for (let offset = 0; offset < devices.length; offset += 100) {
    const batch = devices.slice(offset, offset + 100);
    try {
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
      if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST', headers,
        body: JSON.stringify(batch.map(device => ({ to: device.expo_push_token, title, body, data, sound: 'default', channelId: 'task-updates' }))),
      });
      if (!response.ok) throw new Error(`Expo Push Service returned HTTP ${response.status}`);
      const payload = await response.json();
      const tickets = Array.isArray(payload.data) ? payload.data : [payload.data].filter(Boolean);
      const receipts = {};
      tickets.forEach((ticket, index) => {
        const device = batch[index];
        if (ticket?.status === 'ok' && ticket.id) receipts[ticket.id] = device.id;
        if (ticket?.details?.error === 'DeviceNotRegistered') db.prepare('DELETE FROM push_tokens WHERE id=?').run(device.id);
      });
      const receiptIds = Object.keys(receipts);
      if (receiptIds.length) {
        const timer = setTimeout(async () => {
          try {
            const result = await fetch('https://exp.host/--/api/v2/push/getReceipts', {
              method: 'POST', headers,
              body: JSON.stringify({ ids: receiptIds }),
            });
            const receiptData = await result.json();
            for (const [ticketId, receipt] of Object.entries(receiptData.data || {})) {
              if (receipt?.details?.error === 'DeviceNotRegistered') db.prepare('DELETE FROM push_tokens WHERE id=?').run(receipts[ticketId]);
            }
          } catch (error) { console.warn('Could not check Expo push receipts:', error.message); }
        }, 15 * 60 * 1000);
        timer.unref?.();
      }
    } catch (error) { console.warn('Could not send Taskly push notification:', error.message); }
  }
}
function jobResult(job, workerLocation = null) {
  const distance = workerLocation ? distanceKm(workerLocation.latitude, workerLocation.longitude, job.latitude, job.longitude) : null;
  return { ...job, distance_km: distance === null ? null : Math.round(distance * 10) / 10 };
}

const categories = ['Gardening', 'Cleaning', 'Moving', 'Handywork', 'Pet care', 'Snow work'];
const app = express();
const allowedOrigins = new Set((process.env.CORS_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean));
app.use(cors({ origin(origin, callback) {
  if (!origin || process.env.NODE_ENV !== 'production' || allowedOrigins.has(origin)) return callback(null, true);
  return callback(null, false);
} }));
app.use(express.json({ limit: '1mb' }));
app.get('/api/health', (_req, res) => res.json({ ok: true, serviceArea: 'Matinkylä', radiusKm: SERVICE_RADIUS_KM }));

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, role: userRole, phone = '' } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) return res.status(400).json({ error: 'Enter your name.' });
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (typeof password !== 'string' || password.length < 8) return res.status(400).json({ error: 'Use a password with at least 8 characters.' });
  if (!['customer', 'worker'].includes(userRole)) return res.status(400).json({ error: 'Choose customer or worker.' });
  try {
    const result = db.prepare('INSERT INTO users(name,email,password_hash,role,phone) VALUES(?,?,?,?,?)').run(name.trim(), email.trim().toLowerCase(), await hashPassword(password), userRole, String(phone).trim());
    const userId = Number(result.lastInsertRowid);
    if (userRole === 'worker') db.prepare('INSERT INTO worker_profiles(user_id) VALUES(?)').run(userId);
    const user = db.prepare('SELECT * FROM users WHERE id=?').get(userId);
    const session = issueSession(userId);
    res.status(201).json({ user: publicUser(user), ...session });
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return res.status(409).json({ error: 'An account with that email already exists.' });
    console.error(error); res.status(500).json({ error: 'Could not create your account.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = req.body?.password;
  const user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
  if (!user || typeof password !== 'string' || !(await verifyPassword(password, user.password_hash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
  const session = issueSession(user.id);
  res.json({ user: publicUser(user), ...session });
});

app.get('/api/auth/me', auth, (req, res) => {
  const result = publicUser(req.user);
  if (req.user.role === 'worker') result.worker = db.prepare('SELECT available, radius_km, latitude, longitude, skills FROM worker_profiles WHERE user_id=?').get(req.user.id);
  res.json({ user: result });
});
app.post('/api/auth/logout', auth, (req, res) => { db.prepare('DELETE FROM sessions WHERE token_hash=?').run(req.tokenHash); res.json({ ok: true }); });
app.patch('/api/profile', auth, (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  if (name.length < 2) return res.status(400).json({ error: 'Name must have at least 2 characters.' });
  db.prepare('UPDATE users SET name=?, phone=? WHERE id=?').run(name, phone, req.user.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)) });
});
app.get('/api/profiles/:id', auth, (req, res) => {
  const profile = db.prepare('SELECT id,name,role,created_at FROM users WHERE id=?').get(Number(req.params.id));
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });
  const summary = ratingSummary(profile.id);
  const reviews = db.prepare(`SELECT r.id,r.booking_id,r.stars,r.comment,r.created_at,u.id AS reviewer_id,u.name AS reviewer_name
    FROM ratings r JOIN users u ON u.id=r.reviewer_id WHERE r.reviewee_id=? ORDER BY r.created_at DESC LIMIT 50`).all(profile.id);
  res.json({ profile: { ...profile, rating: summary.average, review_count: summary.count, reviews } });
});
app.patch('/api/workers/settings', auth, role('worker'), (req, res) => {
  const { available, radiusKm, latitude, longitude, skills } = req.body || {};
  const old = db.prepare('SELECT * FROM worker_profiles WHERE user_id=?').get(req.user.id);
  const lat = Number.isFinite(latitude) ? latitude : old.latitude;
  const lng = Number.isFinite(longitude) ? longitude : old.longitude;
  const radius = Number.isFinite(radiusKm) ? radiusKm : old.radius_km;
  if (!allowedPoint(lat, lng)) return res.status(400).json({ error: 'Worker location must be within 5 km of Matinkylä.' });
  if (radius < 1 || radius > SERVICE_RADIUS_KM) return res.status(400).json({ error: 'Choose a radius between 1 and 5 km.' });
  db.prepare('UPDATE worker_profiles SET available=?, radius_km=?, latitude=?, longitude=?, skills=? WHERE user_id=?')
    .run(available === undefined ? old.available : available ? 1 : 0, radius, lat, lng, JSON.stringify(Array.isArray(skills) ? skills : JSON.parse(old.skills)), req.user.id);
  res.json({ worker: db.prepare('SELECT available,radius_km,latitude,longitude,skills FROM worker_profiles WHERE user_id=?').get(req.user.id) });
});

app.get('/api/jobs', auth, (req, res) => {
  const { category } = req.query;
  if (req.user.role === 'customer') {
    const rows = db.prepare(`SELECT j.*, u.name AS customer_name, u.id AS customer_id,
      (SELECT ROUND(AVG(r.stars),1) FROM ratings r WHERE r.reviewee_id=u.id) AS customer_rating,
      (SELECT COUNT(*) FROM ratings r WHERE r.reviewee_id=u.id) AS customer_review_count,
      w.id AS worker_id,w.name AS worker_name,
      (SELECT ROUND(AVG(r.stars),1) FROM ratings r WHERE r.reviewee_id=w.id) AS worker_rating,
      (SELECT COUNT(*) FROM ratings r WHERE r.reviewee_id=w.id) AS worker_review_count
      FROM jobs j JOIN users u ON u.id=j.customer_id
      LEFT JOIN bookings b ON b.job_id=j.id AND b.status IN ('accepted','completed')
      LEFT JOIN users w ON w.id=b.worker_id WHERE j.customer_id=? ORDER BY j.created_at DESC`).all(req.user.id);
    return res.json({ jobs: rows.map(j => jobResult(j)) });
  }
  const worker = db.prepare('SELECT * FROM worker_profiles WHERE user_id=?').get(req.user.id);
  const rows = db.prepare(`SELECT j.*, u.name AS customer_name,u.id AS customer_id,
    (SELECT ROUND(AVG(r.stars),1) FROM ratings r WHERE r.reviewee_id=u.id) AS customer_rating,
    (SELECT COUNT(*) FROM ratings r WHERE r.reviewee_id=u.id) AS customer_review_count
    FROM jobs j JOIN users u ON u.id=j.customer_id WHERE j.status='open' AND (? IS NULL OR j.category=?) ORDER BY j.created_at DESC`).all(category || null, category || null);
  res.json({ jobs: rows.map(j => jobResult(j, worker)).filter(j => j.distance_km <= worker.radius_km) });
});

app.post('/api/jobs', auth, role('customer'), (req, res) => {
  const { title, category, description, latitude, longitude, address, locationConfirmed, price, scheduledAt, estimatedDuration } = req.body || {};
  const lat = Number(latitude), lng = Number(longitude), amount = Number(price);
  if (typeof title !== 'string' || title.trim().length < 4) return res.status(400).json({ error: 'Task title must have at least 4 characters.' });
  if (!categories.includes(category)) return res.status(400).json({ error: 'Choose a valid task category.' });
  if (typeof description !== 'string' || description.trim().length < 8) return res.status(400).json({ error: 'Add a little more detail about the task.' });
  if (!allowedPoint(lat, lng)) return res.status(400).json({ error: 'Task location must be within the 5 km Matinkylä service area.' });
  if (locationConfirmed !== true) return res.status(400).json({ error: 'Confirm the task location before publishing.' });
  if (typeof address !== 'string' || address.trim().length < 3 || address.trim().length > 240) return res.status(400).json({ error: 'Enter a valid address for the task.' });
  if (!Number.isFinite(amount) || amount < 5 || amount > 2000) return res.status(400).json({ error: 'Enter a price between €5 and €2,000.' });
  if (typeof scheduledAt !== 'string' || !scheduledAt.trim()) return res.status(400).json({ error: 'Choose when the task should be done.' });
  if (typeof estimatedDuration !== 'string' || !estimatedDuration.trim()) return res.status(400).json({ error: 'Add an estimated task duration.' });
  const result = db.prepare('INSERT INTO jobs(customer_id,title,category,description,latitude,longitude,price,scheduled_at,estimated_duration,address) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .run(req.user.id, title.trim(), category, description.trim(), lat, lng, amount, scheduledAt, estimatedDuration.trim(), address.trim());
  const job = db.prepare('SELECT * FROM jobs WHERE id=?').get(Number(result.lastInsertRowid));
  const workers = db.prepare('SELECT user_id,latitude,longitude,radius_km FROM worker_profiles WHERE available=1').all();
  for (const worker of workers) if (distanceKm(worker.latitude, worker.longitude, lat, lng) <= worker.radius_km) notify(worker.user_id, 'new_job', `A new ${category.toLowerCase()} task is available nearby.`, job.id);
  res.status(201).json({ job: jobResult(job) });
});

app.delete('/api/jobs/:id', auth, role('customer'), (req,res) => {
  const id=Number(req.params.id);
  const job=db.prepare('SELECT * FROM jobs WHERE id=? AND customer_id=?').get(id,req.user.id);
  if(!Number.isInteger(id)||!job)return res.status(404).json({error:'Task not found or you do not own it.'});
  if(job.status!=='open')return res.status(409).json({error:'Only open tasks without an accepted booking can be deleted.'});
  const booking=db.prepare("SELECT id FROM bookings WHERE job_id=? AND status='accepted'").get(id);
  if(booking)return res.status(409).json({error:'This task has an active booking and cannot be deleted.'});
  try {
    db.exec('BEGIN IMMEDIATE');
    db.prepare('DELETE FROM notifications WHERE job_id=? OR booking_id IN (SELECT id FROM bookings WHERE job_id=?)').run(id,id);
    db.prepare('DELETE FROM bookings WHERE job_id=?').run(id);
    db.prepare('DELETE FROM jobs WHERE id=? AND customer_id=?').run(id,req.user.id);
    db.exec('COMMIT');
    res.json({deleted:true,id});
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    console.error('Task deletion failed:',error);
    res.status(500).json({error:'Task could not be deleted. Please try again.'});
  }
});

app.post('/api/jobs/:id/respond', auth, role('worker'), (req, res) => {
  const jobId = Number(req.params.id), decision = req.body?.decision;
  if (!['accept', 'reject'].includes(decision)) return res.status(400).json({ error: 'Choose accept or reject.' });
  const job = db.prepare('SELECT * FROM jobs WHERE id=?').get(jobId);
  if (!job || job.status !== 'open') return res.status(409).json({ error: 'This task is no longer available.' });
  const worker = db.prepare('SELECT * FROM worker_profiles WHERE user_id=?').get(req.user.id);
  if (!worker.available) return res.status(403).json({ error: 'Set your profile to available before responding to tasks.' });
  if (distanceKm(worker.latitude, worker.longitude, job.latitude, job.longitude) > worker.radius_km) return res.status(403).json({ error: 'This task is outside your working radius.' });
  const exists = db.prepare('SELECT id FROM bookings WHERE job_id=? AND worker_id=?').get(jobId, req.user.id);
  if (exists) return res.status(409).json({ error: 'You already responded to this task.' });
  if (decision === 'reject') {
    db.prepare(`INSERT INTO bookings(job_id,worker_id,status) VALUES(?,?,'rejected')`).run(jobId, req.user.id);
    return res.json({ status: 'rejected' });
  }
  try {
    db.exec('BEGIN IMMEDIATE');
    const result = db.prepare(`INSERT INTO bookings(job_id,worker_id,status) VALUES(?,?,'accepted')`).run(jobId, req.user.id);
    const update = db.prepare(`UPDATE jobs SET status='assigned' WHERE id=? AND status='open'`).run(jobId);
    if (update.changes !== 1) throw new Error('TASK_TAKEN');
    db.exec('COMMIT');
    const bookingId = Number(result.lastInsertRowid);
    notify(job.customer_id, 'booking_accepted', `${req.user.name} accepted your task: ${job.title}.`, job.id, bookingId);
    res.json({ status: 'accepted', bookingId });
  } catch (error) { try { db.exec('ROLLBACK'); } catch {} res.status(409).json({ error: error.message === 'TASK_TAKEN' ? 'Another worker already accepted this task.' : 'Could not accept this task.' }); }
});

app.get('/api/bookings', auth, (req, res) => {
  const field = req.user.role === 'customer' ? 'j.customer_id' : 'b.worker_id';
  const rows = db.prepare(`SELECT b.*, j.title, j.category, j.description, j.price, j.area, j.latitude, j.longitude, j.scheduled_at, j.estimated_duration, j.status AS job_status,
    c.id AS customer_id,c.name AS customer_name,w.id AS worker_id,w.name AS worker_name,
    (SELECT ROUND(AVG(r.stars),1) FROM ratings r WHERE r.reviewee_id=c.id) AS customer_rating,
    (SELECT COUNT(*) FROM ratings r WHERE r.reviewee_id=c.id) AS customer_review_count,
    (SELECT ROUND(AVG(r.stars),1) FROM ratings r WHERE r.reviewee_id=w.id) AS worker_rating,
    (SELECT COUNT(*) FROM ratings r WHERE r.reviewee_id=w.id) AS worker_review_count,
    (SELECT stars FROM ratings r WHERE r.booking_id=b.id AND r.reviewer_id=?) AS my_rating
    FROM bookings b JOIN jobs j ON j.id=b.job_id JOIN users c ON c.id=j.customer_id JOIN users w ON w.id=b.worker_id WHERE ${field}=? AND b.status!='rejected' ORDER BY b.updated_at DESC`).all(req.user.id, req.user.id);
  res.json({ bookings: rows });
});

app.post('/api/bookings/:id/ratings', auth, (req, res) => {
  const booking = db.prepare(`SELECT b.*,j.customer_id,j.status AS job_status,j.title FROM bookings b JOIN jobs j ON j.id=b.job_id WHERE b.id=?`).get(Number(req.params.id));
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  if (booking.status !== 'completed' || booking.job_status !== 'completed') return res.status(409).json({ error: 'Ratings are available after the task is completed.' });
  const isCustomer = req.user.id === booking.customer_id;
  const isWorker = req.user.id === booking.worker_id;
  if (!isCustomer && !isWorker) return res.status(403).json({ error: 'Only people on this booking can leave a rating.' });
  const stars = Number(req.body?.stars);
  const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return res.status(400).json({ error: 'Choose a rating from 1 to 5 stars.' });
  if (comment.length > 1000) return res.status(400).json({ error: 'Review must be 1,000 characters or fewer.' });
  const revieweeId = isCustomer ? booking.worker_id : booking.customer_id;
  try {
    db.prepare('INSERT INTO ratings(booking_id,reviewer_id,reviewee_id,stars,comment) VALUES(?,?,?,?,?)').run(booking.id, req.user.id, revieweeId, stars, comment);
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return res.status(409).json({ error: 'You already rated this person for this booking.' });
    throw error;
  }
  const summary = ratingSummary(revieweeId);
  res.status(201).json({ rating: { booking_id: booking.id, reviewer_id: req.user.id, reviewee_id: revieweeId, stars, comment }, profile_rating: summary.average, review_count: summary.count });
});

app.patch('/api/bookings/:id/status', auth, (req, res) => {
  const booking = db.prepare(`SELECT b.*, j.customer_id, j.title, j.status AS job_status FROM bookings b JOIN jobs j ON j.id=b.job_id WHERE b.id=?`).get(Number(req.params.id));
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  const next = req.body?.status;
  if (!['completed', 'cancelled'].includes(next)) return res.status(400).json({ error: 'Choose completed or cancelled.' });
  const allowed = next === 'completed' ? req.user.role === 'customer' && req.user.id === booking.customer_id : req.user.id === booking.customer_id || req.user.id === booking.worker_id;
  if (!allowed) return res.status(403).json({ error: 'You cannot change this booking.' });
  if (booking.status !== 'accepted') return res.status(409).json({ error: 'Only accepted bookings can be completed or cancelled.' });
  try {
    db.exec('BEGIN IMMEDIATE');
    db.prepare('UPDATE bookings SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(next, booking.id);
    db.prepare('UPDATE jobs SET status=? WHERE id=?').run(next === 'completed' ? 'completed' : 'open', booking.job_id);
    db.exec('COMMIT');
  } catch { try { db.exec('ROLLBACK'); } catch {} return res.status(500).json({ error: 'Could not update booking status.' }); }
  const otherId = req.user.id === booking.customer_id ? booking.worker_id : booking.customer_id;
  notify(otherId, next === 'completed' ? 'job_completed' : 'booking_cancelled', next === 'completed' ? `The task “${booking.title}” is marked complete.` : `The booking for “${booking.title}” was cancelled.`, booking.job_id, booking.id);
  notify(req.user.id, next === 'completed' ? 'job_completed' : 'booking_cancelled', next === 'completed' ? `You completed “${booking.title}”.` : `You cancelled “${booking.title}”.`, booking.job_id, booking.id);
  res.json({ status: next });
});

app.get('/api/notifications', auth, (req, res) => {
  const notifications = db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50').all(req.user.id);
  res.json({ notifications });
});
app.post('/api/push/register', auth, (req, res) => {
  const token = req.body?.token;
  const platform = req.body?.platform;
  if (typeof token !== 'string' || token.length > 200 || !/^(Exponent|Expo)PushToken\[[^\]]+\]$/.test(token)) {
    return res.status(400).json({ error: 'A valid Expo push token is required.' });
  }
  if (!['ios', 'android'].includes(platform)) return res.status(400).json({ error: 'Choose a supported device platform.' });
  db.prepare(`INSERT INTO push_tokens(user_id,expo_push_token,platform) VALUES(?,?,?)
    ON CONFLICT(expo_push_token) DO UPDATE SET user_id=excluded.user_id,platform=excluded.platform,updated_at=CURRENT_TIMESTAMP`)
    .run(req.user.id, token, platform);
  res.json({ registered: true });
});
app.post('/api/push/unregister', auth, (req, res) => {
  const token = req.body?.token;
  if (typeof token === 'string') db.prepare('DELETE FROM push_tokens WHERE user_id=? AND expo_push_token=?').run(req.user.id, token);
  res.json({ unregistered: true });
});
app.patch('/api/notifications/read', auth, (req, res) => {
  db.prepare('UPDATE notifications SET is_read=1 WHERE user_id=?').run(req.user.id);
  res.json({ ok: true });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'Unexpected server error.' });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Taskly API listening on http://0.0.0.0:${PORT}`);
  console.log('Service area: Matinkylä (5 km radius)');
});
function close() { server.close(() => { db.close(); process.exit(0); }); }
process.on('SIGINT', close);
process.on('SIGTERM', close);

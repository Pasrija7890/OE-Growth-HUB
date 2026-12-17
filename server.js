// Operating Engineers Growth Hub - server for Render
// Stores every record as a JSON document: (collection, id) -> text.
// Uses PostgreSQL when DATABASE_URL is set, otherwise a local JSON file (temporary on Render free plan).
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const COLS = ['emps','sups','dls','kls','tests','trs','asg','tra','kz','sb','cfg','tus','ads','posts','moods','gal'];
const BUILTIN = { admin: 'admin123', trainer: 'trainer123', kaizenlead: 'kaizen123' };
const okCol = c => COLS.includes(c);
const okId = id => typeof id === 'string' && /^[A-Za-z0-9_@.-]{1,120}$/.test(id);

/* ---------- storage ---------- */
let store;
let seq = Date.now();
const tick = () => (seq = Math.max(seq + 1, Date.now()));

async function pgStore(url) {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
  await pool.query(`CREATE TABLE IF NOT EXISTS docs (c TEXT NOT NULL, id TEXT NOT NULL, j TEXT, del BOOLEAN NOT NULL DEFAULT FALSE, upd BIGINT NOT NULL, PRIMARY KEY (c, id))`);
  await pool.query(`CREATE INDEX IF NOT EXISTS docs_upd ON docs (upd)`);
  const m = await pool.query('SELECT COALESCE(MAX(upd),0) AS m FROM docs');
  seq = Math.max(seq, Number(m.rows[0].m));
  return {
    kind: 'postgres',
    async since(n) { return (await pool.query('SELECT c,id,j,del,upd FROM docs WHERE upd > $1 ORDER BY upd', [n])).rows.map(r => ({ ...r, upd: Number(r.upd) })); },
    async put(c, id, j) { const u = tick(); await pool.query(`INSERT INTO docs (c,id,j,del,upd) VALUES ($1,$2,$3,FALSE,$4) ON CONFLICT (c,id) DO UPDATE SET j=EXCLUDED.j, del=FALSE, upd=EXCLUDED.upd`, [c, id, j, u]); return u; },
    async del(c, id) { const u = tick(); await pool.query(`INSERT INTO docs (c,id,j,del,upd) VALUES ($1,$2,NULL,TRUE,$3) ON CONFLICT (c,id) DO UPDATE SET j=NULL, del=TRUE, upd=EXCLUDED.upd`, [c, id, u]); return u; },
    async list(c) { return (await pool.query('SELECT id,j FROM docs WHERE c=$1 AND del=FALSE', [c])).rows; },
  };
}

function fileStore(file) {
  let data = {};
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { data = {}; }
  Object.values(data).forEach(r => { seq = Math.max(seq, r.upd || 0); });
  let t = null;
  const persist = () => { clearTimeout(t); t = setTimeout(() => { try { fs.writeFileSync(file, JSON.stringify(data)); } catch (e) { console.error('save failed', e.message); } }, 300); };
  return {
    kind: 'file',
    async since(n) { return Object.values(data).filter(r => r.upd > n).sort((a, b) => a.upd - b.upd); },
    async put(c, id, j) { const u = tick(); data[c + '/' + id] = { c, id, j, del: false, upd: u }; persist(); return u; },
    async del(c, id) { const u = tick(); data[c + '/' + id] = { c, id, j: null, del: true, upd: u }; persist(); return u; },
    async list(c) { return Object.values(data).filter(r => r.c === c && !r.del).map(r => ({ id: r.id, j: r.j })); },
  };
}

/* ---------- sessions (signed tokens) ---------- */
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
const makeToken = (u, role) => { const p = Buffer.from(JSON.stringify({ u, role, exp: Date.now() + 12 * 3600e3 })).toString('base64url'); return p + '.' + sign(p); };
function readToken(t) {
  if (!t || !t.includes('.')) return null;
  const [p, s] = t.split('.');
  const good = sign(p);
  if (s.length !== good.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(good))) return null;
  try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return o.exp > Date.now() ? o : null; } catch (e) { return null; }
}
const auth = (req, res, next) => { const o = readToken((req.headers.authorization || '').replace(/^Bearer /, '')); if (!o) return res.status(401).json({ error: 'login required' }); req.user = o; next(); };

/* ---------- login attempt limit ---------- */
const tries = new Map();
function limited(ip) { const now = Date.now(), r = (tries.get(ip) || []).filter(x => now - x < 60e3); r.push(now); tries.set(ip, r); return r.length > 12; }

async function findUser(u, p) {
  const parse = rows => rows.map(r => { try { return JSON.parse(r.j); } catch (e) { return null; } }).filter(Boolean);
  if (BUILTIN[u]) {
    const cfg = parse(await store.list('cfg')).find(x => x.id === u);
    return p === ((cfg && cfg.pw) || BUILTIN[u]) ? (u === 'kaizenlead' ? 'kl' : u === 'trainer' ? 'trainer' : 'admin') : null;
  }
  for (const [c, role] of [['ads', 'admin'], ['tus', 'trainer'], ['kls', 'kl'], ['dls', 'dl'], ['sups', 'sup']]) {
    const x = parse(await store.list(c)).find(a => String(a.id).toLowerCase() === u);
    if (x) return x.pw === p ? role : null;
  }
  const e = parse(await store.list('emps')).find(a => String(a.id).toLowerCase() === u);
  return e && e.pw === p ? 'emp' : null;
}

/* ---------- app ---------- */
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '3mb' }));
app.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN' }); next(); });

app.get('/healthz', (req, res) => res.json({ ok: true, storage: store.kind }));

// Login page photos are public so the login slideshow can show them.
app.get('/api/public', async (req, res) => {
  const rows = await store.list('gal');
  res.json({ gal: rows.map(r => r.j) });
});

app.post('/api/login', async (req, res) => {
  if (limited(req.ip)) return res.status(429).json({ error: 'too many attempts' });
  const u = String(req.body.u || '').trim().toLowerCase(), p = String(req.body.p || '').trim();
  if (!u || !p) return res.status(400).json({ error: 'missing' });
  const role = await findUser(u, p);
  if (!role) return res.status(401).json({ error: 'wrong login' });
  res.json({ token: makeToken(u, role), role });
});

app.get('/api/sync', auth, async (req, res) => {
  const since = Number(req.query.since) || 0;
  const rows = await store.since(since);
  res.json({ now: seq, ch: rows.filter(r => since > 0 || !r.del).map(r => ({ c: r.c, id: r.id, j: r.del ? null : r.j })) });
});

app.put('/api/doc/:c/:id', auth, async (req, res) => {
  const { c, id } = req.params;
  if (!okCol(c) || !okId(id) || typeof req.body.j !== 'string') return res.status(400).json({ error: 'bad request' });
  res.json({ upd: await store.put(c, id, req.body.j) });
});

app.delete('/api/doc/:c/:id', auth, async (req, res) => {
  const { c, id } = req.params;
  if (!okCol(c) || !okId(id)) return res.status(400).json({ error: 'bad request' });
  res.json({ upd: await store.del(c, id) });
});

app.use(express.static(path.join(__dirname, 'public'), { maxAge: '5m' }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'server error' }); });

(async () => {
  store = process.env.DATABASE_URL ? await pgStore(process.env.DATABASE_URL) : fileStore(process.env.DATA_FILE || path.join(__dirname, 'data.json'));
  app.listen(PORT, () => console.log(`Growth Hub running on port ${PORT} using ${store.kind} storage`));
})().catch(e => { console.error('Startup failed:', e); process.exit(1); });

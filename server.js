/**
 * Jaan Kichu Khaba — backend
 * Zero external dependencies. Just plain Node.js (http, fs, crypto).
 *
 * Run:   node server.js
 * Then open:
 *   http://localhost:3000        -> the customer-facing site
 *   http://localhost:3000/admin  -> the admin panel
 *
 * Admin login (change these before real use!):
 *   set env vars ADMIN_USER / ADMIN_PASS, or fall back to defaults below.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_USER = process.env.ADMIN_USER || 'ishtiak';
const ADMIN_PASS = process.env.ADMIN_PASS || '123456';

const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const PROMOS_FILE = path.join(DATA_DIR, 'promos.json');

// ---------- default seed data ----------
const DEFAULT_PRODUCTS = [
  { id: 'p1', name: 'বিরিয়ানি', emoji: '🍛', price: 250, active: true },
  { id: 'p2', name: 'ফুচকা', emoji: '🥟', price: 60, active: true },
  { id: 'p3', name: 'পিৎজা', emoji: '🍕', price: 450, active: true },
  { id: 'p4', name: 'বার্গার', emoji: '🍔', price: 180, active: true },
  { id: 'p5', name: 'আইসক্রিম', emoji: '🍦', price: 90, active: true },
  { id: 'p6', name: 'চা ও সিঙ্গারা', emoji: '🍵', price: 40, active: true },
];

// ---------- storage helpers ----------
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(ORDERS_FILE)) fs.writeFileSync(ORDERS_FILE, '[]', 'utf-8');
if (!fs.existsSync(PRODUCTS_FILE)) fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(DEFAULT_PRODUCTS, null, 2), 'utf-8');
if (!fs.existsSync(PROMOS_FILE)) fs.writeFileSync(PROMOS_FILE, '[]', 'utf-8');

function readJsonFile(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (e) {
    return fallback;
  }
}
function writeJsonFile(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
}

const readOrders = () => readJsonFile(ORDERS_FILE, []);
const writeOrders = (orders) => writeJsonFile(ORDERS_FILE, orders);
const readProducts = () => readJsonFile(PRODUCTS_FILE, []);
const writeProducts = (products) => writeJsonFile(PRODUCTS_FILE, products);
const readPromos = () => readJsonFile(PROMOS_FILE, []);
const writePromos = (promos) => writeJsonFile(PROMOS_FILE, promos);

function nextOrderNumber(orders) {
  const n = orders.length + 1;
  return 'ORD-' + String(n).padStart(4, '0');
}
function genId(prefix) {
  return prefix + '_' + crypto.randomBytes(5).toString('hex');
}

// ---------- promo helpers ----------
function findPromo(promos, code) {
  const c = String(code || '').trim().toUpperCase();
  return promos.find((p) => p.code === c);
}

function evaluatePromo(promo, subtotal) {
  if (!promo) return { valid: false, error: 'প্রোমো কোড খুঁজে পাওয়া যায়নি' };
  if (!promo.active) return { valid: false, error: 'এই প্রোমো কোডটি বন্ধ আছে' };
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() < Date.now()) {
    return { valid: false, error: 'প্রোমো কোডের মেয়াদ শেষ হয়ে গেছে' };
  }
  if (promo.maxUses && Number(promo.usedCount || 0) >= Number(promo.maxUses)) {
    return { valid: false, error: 'এই প্রোমো কোডের ব্যবহারসীমা শেষ' };
  }
  if (promo.minOrder && subtotal < Number(promo.minOrder)) {
    return { valid: false, error: `সর্বনিম্ন অর্ডার ৳${promo.minOrder} হতে হবে` };
  }
  let discount = 0;
  if (promo.type === 'percent') {
    discount = (subtotal * Number(promo.value)) / 100;
    if (promo.maxDiscount) discount = Math.min(discount, Number(promo.maxDiscount));
  } else {
    discount = Number(promo.value);
  }
  discount = Math.min(discount, subtotal);
  discount = Math.round(discount * 100) / 100;
  const total = Math.round((subtotal - discount) * 100) / 100;
  return { valid: true, discount, total, promo };
}

// ---------- very small session store (in-memory) ----------
const sessions = new Map(); // token -> expiry timestamp
const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

function createSession() {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function isValidSession(token) {
  if (!token) return false;
  const expiry = sessions.get(token);
  if (!expiry) return false;
  if (Date.now() > expiry) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function getBearerToken(req) {
  const header = req.headers['authorization'] || '';
  const match = header.match(/^Bearer (.+)$/);
  return match ? match[1] : null;
}

function requireAdmin(req, res) {
  const token = getBearerToken(req);
  if (!isValidSession(token)) {
    sendJson(res, 401, { ok: false, error: 'Unauthorized' });
    return false;
  }
  return true;
}

// ---------- static file serving ----------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function serveStatic(req, res, filePath) {
  const ext = path.extname(filePath);
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

// ---------- body parsing ----------
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1e6) req.destroy(); // 1MB safety limit
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

// ---------- finance calculations ----------
function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function daysAgo(n) { const x = startOfDay(new Date()); x.setDate(x.getDate() - n); return x; }

function computeFinance(orders) {
  const totalOrders = orders.length;
  const grossRevenue = orders.reduce((s, o) => s + (Number(o.subtotal != null ? o.subtotal : o.price) || 0), 0);
  const totalDiscount = orders.reduce((s, o) => s + (Number(o.discount) || 0), 0);
  const netRevenue = orders.reduce((s, o) => s + (Number(o.total != null ? o.total : o.price) || 0), 0);
  const avgOrderValue = totalOrders ? Math.round((netRevenue / totalOrders) * 100) / 100 : 0;

  const todayStart = startOfDay(new Date());
  const weekStart = daysAgo(6);
  const monthStart = daysAgo(29);

  const sumSince = (since) => orders
    .filter((o) => new Date(o.createdAt) >= since)
    .reduce((s, o) => s + (Number(o.total != null ? o.total : o.price) || 0), 0);

  const revenueToday = sumSince(todayStart);
  const revenueThisWeek = sumSince(weekStart);
  const revenueThisMonth = sumSince(monthStart);

  // top products
  const productMap = new Map();
  orders.forEach((o) => {
    const key = o.food || 'Unknown';
    const cur = productMap.get(key) || { name: key, emoji: o.emoji || '', units: 0, revenue: 0 };
    cur.units += 1;
    cur.revenue += Number(o.total != null ? o.total : o.price) || 0;
    productMap.set(key, cur);
  });
  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);

  // last 7 days revenue series
  const last7 = [];
  for (let i = 6; i >= 0; i--) {
    const dayStart = daysAgo(i);
    const dayEnd = new Date(dayStart); dayEnd.setDate(dayEnd.getDate() + 1);
    const dayRevenue = orders
      .filter((o) => new Date(o.createdAt) >= dayStart && new Date(o.createdAt) < dayEnd)
      .reduce((s, o) => s + (Number(o.total != null ? o.total : o.price) || 0), 0);
    last7.push({ date: dayStart.toISOString().slice(0, 10), revenue: Math.round(dayRevenue * 100) / 100 });
  }

  // promo performance
  const promoMap = new Map();
  orders.forEach((o) => {
    if (!o.promoCode) return;
    const cur = promoMap.get(o.promoCode) || { code: o.promoCode, uses: 0, totalDiscount: 0 };
    cur.uses += 1;
    cur.totalDiscount += Number(o.discount) || 0;
    promoMap.set(o.promoCode, cur);
  });
  const promoPerformance = Array.from(promoMap.values()).sort((a, b) => b.uses - a.uses);

  return {
    totalOrders,
    grossRevenue: Math.round(grossRevenue * 100) / 100,
    totalDiscount: Math.round(totalDiscount * 100) / 100,
    netRevenue: Math.round(netRevenue * 100) / 100,
    avgOrderValue,
    revenueToday: Math.round(revenueToday * 100) / 100,
    revenueThisWeek: Math.round(revenueThisWeek * 100) / 100,
    revenueThisMonth: Math.round(revenueThisMonth * 100) / 100,
    topProducts,
    last7,
    promoPerformance,
  };
}

// ---------- request handler ----------
const server = http.createServer(async (req, res) => {
  const [pathname] = req.url.split('?');

  try {
    // ===================== PUBLIC API =====================

    // ---- list active products (storefront menu) ----
    if (pathname === '/api/products' && req.method === 'GET') {
      const products = readProducts().filter((p) => p.active);
      return sendJson(res, 200, { ok: true, products });
    }

    // ---- validate / preview a promo code (storefront checkout) ----
    if (pathname === '/api/promo/apply' && req.method === 'POST') {
      const data = await readJsonBody(req);
      const subtotal = Number(data.subtotal) || 0;
      const promos = readPromos();
      const promo = findPromo(promos, data.code);
      const result = evaluatePromo(promo, subtotal);
      if (!result.valid) return sendJson(res, 400, { ok: false, error: result.error });
      return sendJson(res, 200, {
        ok: true,
        code: promo.code,
        discount: result.discount,
        subtotal,
        total: result.total,
      });
    }

    // ---- create an order (called from the customer payment flow) ----
    if (pathname === '/api/orders' && req.method === 'POST') {
      const data = await readJsonBody(req);
      const orders = readOrders();
      const subtotal = Number(data.price) || 0;
      let discount = 0;
      let total = subtotal;
      let promoCode = null;

      if (data.promoCode) {
        const promos = readPromos();
        const promo = findPromo(promos, data.promoCode);
        const result = evaluatePromo(promo, subtotal);
        if (result.valid) {
          discount = result.discount;
          total = result.total;
          promoCode = promo.code;
          promo.usedCount = Number(promo.usedCount || 0) + 1;
          writePromos(promos);
        }
      }

      const order = {
        orderNumber: nextOrderNumber(orders),
        food: data.food || 'Unknown',
        emoji: data.emoji || '',
        subtotal: Math.round(subtotal * 100) / 100,
        discount: Math.round(discount * 100) / 100,
        total: Math.round(total * 100) / 100,
        price: Math.round(total * 100) / 100, // kept for backward compatibility
        promoCode,
        phone: data.phone || '',
        trx: data.trx || '',
        status: 'Paid (demo)',
        createdAt: new Date().toISOString(),
      };
      orders.unshift(order); // newest first
      writeOrders(orders);
      return sendJson(res, 201, { ok: true, order });
    }

    // ---- admin login ----
    if (pathname === '/api/admin/login' && req.method === 'POST') {
      const data = await readJsonBody(req);
      if (data.username === ADMIN_USER && data.password === ADMIN_PASS) {
        const token = createSession();
        return sendJson(res, 200, { ok: true, token });
      }
      return sendJson(res, 401, { ok: false, error: 'ভুল আইডি বা পাসওয়ার্ড' });
    }

    // ---- admin logout ----
    if (pathname === '/api/admin/logout' && req.method === 'POST') {
      const token = getBearerToken(req);
      if (token) sessions.delete(token);
      return sendJson(res, 200, { ok: true });
    }

    // ===================== ADMIN API (auth required) =====================

    // ---- orders list ----
    if (pathname === '/api/orders' && req.method === 'GET') {
      if (!requireAdmin(req, res)) return;
      const orders = readOrders();
      return sendJson(res, 200, { ok: true, orders });
    }

    // ---- finance summary ----
    if (pathname === '/api/admin/finance' && req.method === 'GET') {
      if (!requireAdmin(req, res)) return;
      const orders = readOrders();
      return sendJson(res, 200, { ok: true, finance: computeFinance(orders) });
    }

    // ---- products: list all (admin, includes inactive) ----
    if (pathname === '/api/admin/products' && req.method === 'GET') {
      if (!requireAdmin(req, res)) return;
      return sendJson(res, 200, { ok: true, products: readProducts() });
    }

    // ---- products: create ----
    if (pathname === '/api/admin/products' && req.method === 'POST') {
      if (!requireAdmin(req, res)) return;
      const data = await readJsonBody(req);
      if (!data.name || Number(data.price) < 0 || isNaN(Number(data.price))) {
        return sendJson(res, 400, { ok: false, error: 'নাম ও সঠিক দাম আবশ্যক' });
      }
      const products = readProducts();
      const product = {
        id: genId('p'),
        name: String(data.name).trim(),
        emoji: data.emoji || '🍽️',
        price: Number(data.price),
        active: data.active !== false,
      };
      products.push(product);
      writeProducts(products);
      return sendJson(res, 201, { ok: true, product });
    }

    // ---- products: update / delete by id ----
    const productMatch = pathname.match(/^\/api\/admin\/products\/([^\/]+)$/);
    if (productMatch && (req.method === 'PUT' || req.method === 'DELETE')) {
      if (!requireAdmin(req, res)) return;
      const id = decodeURIComponent(productMatch[1]);
      const products = readProducts();
      const idx = products.findIndex((p) => p.id === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Product not found' });

      if (req.method === 'DELETE') {
        const [removed] = products.splice(idx, 1);
        writeProducts(products);
        return sendJson(res, 200, { ok: true, product: removed });
      }

      // PUT (update)
      const data = await readJsonBody(req);
      const p = products[idx];
      if (data.name !== undefined) p.name = String(data.name).trim();
      if (data.emoji !== undefined) p.emoji = data.emoji;
      if (data.price !== undefined) {
        const priceNum = Number(data.price);
        if (isNaN(priceNum) || priceNum < 0) return sendJson(res, 400, { ok: false, error: 'সঠিক দাম দিন' });
        p.price = priceNum;
      }
      if (data.active !== undefined) p.active = !!data.active;
      products[idx] = p;
      writeProducts(products);
      return sendJson(res, 200, { ok: true, product: p });
    }

    // ---- promos: list all ----
    if (pathname === '/api/admin/promos' && req.method === 'GET') {
      if (!requireAdmin(req, res)) return;
      return sendJson(res, 200, { ok: true, promos: readPromos() });
    }

    // ---- promos: create ----
    if (pathname === '/api/admin/promos' && req.method === 'POST') {
      if (!requireAdmin(req, res)) return;
      const data = await readJsonBody(req);
      const code = String(data.code || '').trim().toUpperCase();
      const type = data.type === 'flat' ? 'flat' : 'percent';
      const value = Number(data.value);
      if (!code || isNaN(value) || value <= 0) {
        return sendJson(res, 400, { ok: false, error: 'কোড ও সঠিক ভ্যালু আবশ্যক' });
      }
      const promos = readPromos();
      if (findPromo(promos, code)) {
        return sendJson(res, 400, { ok: false, error: 'এই কোডটি আগে থেকেই আছে' });
      }
      const promo = {
        code,
        type,
        value,
        active: data.active !== false,
        minOrder: data.minOrder ? Number(data.minOrder) : null,
        maxDiscount: data.maxDiscount ? Number(data.maxDiscount) : null,
        maxUses: data.maxUses ? Number(data.maxUses) : null,
        usedCount: 0,
        expiresAt: data.expiresAt || null,
        createdAt: new Date().toISOString(),
      };
      promos.push(promo);
      writePromos(promos);
      return sendJson(res, 201, { ok: true, promo });
    }

    // ---- promos: update / delete by code ----
    const promoMatch = pathname.match(/^\/api\/admin\/promos\/([^\/]+)$/);
    if (promoMatch && (req.method === 'PUT' || req.method === 'DELETE')) {
      if (!requireAdmin(req, res)) return;
      const code = decodeURIComponent(promoMatch[1]).toUpperCase();
      const promos = readPromos();
      const idx = promos.findIndex((p) => p.code === code);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Promo not found' });

      if (req.method === 'DELETE') {
        const [removed] = promos.splice(idx, 1);
        writePromos(promos);
        return sendJson(res, 200, { ok: true, promo: removed });
      }

      const data = await readJsonBody(req);
      const p = promos[idx];
      if (data.type !== undefined) p.type = data.type === 'flat' ? 'flat' : 'percent';
      if (data.value !== undefined) p.value = Number(data.value);
      if (data.active !== undefined) p.active = !!data.active;
      if (data.minOrder !== undefined) p.minOrder = data.minOrder ? Number(data.minOrder) : null;
      if (data.maxDiscount !== undefined) p.maxDiscount = data.maxDiscount ? Number(data.maxDiscount) : null;
      if (data.maxUses !== undefined) p.maxUses = data.maxUses ? Number(data.maxUses) : null;
      if (data.expiresAt !== undefined) p.expiresAt = data.expiresAt || null;
      promos[idx] = p;
      writePromos(promos);
      return sendJson(res, 200, { ok: true, promo: p });
    }

    // ===================== static files =====================
    let filePath;
    if (pathname === '/' || pathname === '') {
      filePath = path.join(PUBLIC_DIR, 'index.html');
    } else if (pathname === '/admin') {
      filePath = path.join(PUBLIC_DIR, 'admin.html');
    } else {
      // prevent path traversal
      const safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
      filePath = path.join(PUBLIC_DIR, safePath);
    }

    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    serveStatic(req, res, filePath);
  } catch (e) {
    return sendJson(res, 500, { ok: false, error: 'Server error' });
  }
});

server.listen(PORT, () => {
  console.log(`\n💗 Jaan Kichu Khaba server running`);
  console.log(`   Storefront:  http://localhost:${PORT}`);
  console.log(`   Admin panel: http://localhost:${PORT}/admin`);
  console.log(`   Admin login: ${ADMIN_USER} / ${ADMIN_PASS}  (change via ADMIN_USER / ADMIN_PASS env vars)\n`);
});

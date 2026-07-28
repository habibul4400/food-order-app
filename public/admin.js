const loginScreen = document.getElementById('loginScreen');
const dashScreen = document.getElementById('dashScreen');
const loginBtn = document.getElementById('loginBtn');
const loginError = document.getElementById('loginError');
const ordersBody = document.getElementById('ordersBody');
const statsRow = document.getElementById('statsRow');

/* ---------------- auth ---------------- */
function getToken() { return sessionStorage.getItem('adminToken'); }
function setToken(t) { sessionStorage.setItem('adminToken', t); }
function clearToken() { sessionStorage.removeItem('adminToken'); }

async function api(path, options = {}) {
  const token = getToken();
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) {
    clearToken();
    showLogin();
    throw new Error('Unauthorized');
  }
  return res.json();
}

function showDash() {
  loginScreen.classList.remove('active');
  dashScreen.classList.add('active');
  loadOrders();
  loadProducts();
  loadPromos();
  loadFinance();
}
function showLogin() {
  dashScreen.classList.remove('active');
  loginScreen.classList.add('active');
}

async function login() {
  const username = document.getElementById('loginUser').value.trim();
  const password = document.getElementById('loginPass').value;
  loginError.textContent = '';
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (data.ok) {
      setToken(data.token);
      showDash();
    } else {
      loginError.textContent = data.error || 'লগইন ব্যর্থ হয়েছে';
    }
  } catch (e) {
    loginError.textContent = 'সার্ভারের সাথে সংযোগ করা যায়নি';
  }
}

loginBtn.addEventListener('click', login);
document.getElementById('loginPass').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') login();
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  const token = getToken();
  try {
    await fetch('/api/admin/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
  } catch (e) {}
  clearToken();
  showLogin();
});

document.getElementById('refreshBtn').addEventListener('click', () => {
  loadOrders(); loadProducts(); loadPromos(); loadFinance();
});

/* ---------------- tabs ---------------- */
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  });
});

/* ---------------- helpers ---------------- */
function fmtTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString('bn-BD', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function maskPhone(phone) {
  if (!phone || phone.length < 4) return phone || '—';
  return phone.slice(0, 5) + 'XXXX' + phone.slice(-2);
}

/* ---------------- ORDERS ---------------- */
async function loadOrders() {
  if (!getToken()) return showLogin();
  try {
    const data = await api('/api/orders');
    renderOrders(data.orders || []);
  } catch (e) {
    if (e.message !== 'Unauthorized') {
      ordersBody.innerHTML = '<tr><td colspan="9" class="empty">সার্ভারের সাথে সংযোগ করা যায়নি</td></tr>';
    }
  }
}

function renderOrders(orders) {
  const totalOrders = orders.length;
  const totalRevenue = orders.reduce((sum, o) => sum + (Number(o.total != null ? o.total : o.price) || 0), 0);
  statsRow.innerHTML = `
    <div class="stat-card"><div class="label">মোট অর্ডার</div><div class="value">${totalOrders}</div></div>
    <div class="stat-card"><div class="label">মোট আয়</div><div class="value">৳${totalRevenue.toFixed(0)}</div></div>
  `;

  if (orders.length === 0) {
    ordersBody.innerHTML = '<tr><td colspan="9" class="empty">এখনো কোনো অর্ডার আসেনি</td></tr>';
    return;
  }

  ordersBody.innerHTML = orders.map(o => {
    const subtotal = o.subtotal != null ? o.subtotal : o.price;
    const discount = o.discount || 0;
    const total = o.total != null ? o.total : o.price;
    return `
    <tr>
      <td><strong>${o.orderNumber}</strong></td>
      <td>${fmtTime(o.createdAt)}</td>
      <td>${o.emoji || ''} ${o.food}</td>
      <td>৳${subtotal}</td>
      <td>${discount ? `-৳${discount} <span style="color:#aaa;">(${o.promoCode || ''})</span>` : '—'}</td>
      <td><strong>৳${total}</strong></td>
      <td>${maskPhone(o.phone)}</td>
      <td>${o.trx}</td>
      <td><span class="status-pill">${o.status}</span></td>
    </tr>
  `;
  }).join('');
}

/* ---------------- PRODUCTS ---------------- */
const productsBody = document.getElementById('productsBody');
const productMsg = document.getElementById('productMsg');

async function loadProducts() {
  try {
    const data = await api('/api/admin/products');
    renderProducts(data.products || []);
  } catch (e) {
    if (e.message !== 'Unauthorized') productsBody.innerHTML = '<tr><td colspan="5" class="empty">লোড করা যায়নি</td></tr>';
  }
}

function renderProducts(products) {
  if (!products.length) {
    productsBody.innerHTML = '<tr><td colspan="5" class="empty">কোনো প্রোডাক্ট নেই</td></tr>';
    return;
  }
  productsBody.innerHTML = products.map(p => `
    <tr data-id="${p.id}">
      <td style="font-size:20px;">${p.emoji}</td>
      <td>${p.name}</td>
      <td>
        <input type="number" class="editable-price" value="${p.price}" data-id="${p.id}" min="0">
      </td>
      <td><span class="status-pill ${p.active ? '' : 'inactive'}">${p.active ? 'সক্রিয়' : 'বন্ধ'}</span></td>
      <td>
        <div class="row-actions">
          <button class="icon-btn ${p.active ? 'toggle-off' : 'toggle-on'}" data-action="toggle" data-id="${p.id}">${p.active ? 'বন্ধ করুন' : 'চালু করুন'}</button>
          <button class="icon-btn delete" data-action="delete" data-id="${p.id}">🗑️ ডিলিট</button>
        </div>
      </td>
    </tr>
  `).join('');
}

document.getElementById('addProductBtn').addEventListener('click', async () => {
  const emoji = document.getElementById('pEmoji').value.trim() || '🍽️';
  const name = document.getElementById('pName').value.trim();
  const price = document.getElementById('pPrice').value;
  productMsg.textContent = '';
  productMsg.className = 'form-msg';
  if (!name || price === '' || Number(price) < 0) {
    productMsg.textContent = 'নাম ও সঠিক দাম দিন';
    productMsg.className = 'form-msg error';
    return;
  }
  try {
    const data = await api('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({ name, emoji, price: Number(price) }),
    });
    if (data.ok) {
      productMsg.textContent = 'প্রোডাক্ট যোগ হয়েছে ✅';
      productMsg.className = 'form-msg success';
      document.getElementById('pEmoji').value = '';
      document.getElementById('pName').value = '';
      document.getElementById('pPrice').value = '';
      loadProducts();
    } else {
      productMsg.textContent = data.error || 'যোগ করা যায়নি';
      productMsg.className = 'form-msg error';
    }
  } catch (e) {}
});

// price edit (on blur / enter), toggle, delete — event delegation
productsBody.addEventListener('change', async (e) => {
  if (e.target.classList.contains('editable-price')) {
    const id = e.target.dataset.id;
    const price = Number(e.target.value);
    if (isNaN(price) || price < 0) return;
    await api('/api/admin/products/' + encodeURIComponent(id), {
      method: 'PUT',
      body: JSON.stringify({ price }),
    });
    loadProducts();
  }
});

productsBody.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.action === 'delete') {
    if (!confirm('এই প্রোডাক্টটি ডিলিট করতে চান?')) return;
    await api('/api/admin/products/' + encodeURIComponent(id), { method: 'DELETE' });
    loadProducts();
  } else if (btn.dataset.action === 'toggle') {
    const row = btn.closest('tr');
    const isActive = row.querySelector('.status-pill').textContent.trim() === 'সক্রিয়';
    await api('/api/admin/products/' + encodeURIComponent(id), {
      method: 'PUT',
      body: JSON.stringify({ active: !isActive }),
    });
    loadProducts();
  }
});

/* ---------------- PROMOS ---------------- */
const promosBody = document.getElementById('promosBody');
const promoMsgForm = document.getElementById('promoMsgForm');

async function loadPromos() {
  try {
    const data = await api('/api/admin/promos');
    renderPromos(data.promos || []);
  } catch (e) {
    if (e.message !== 'Unauthorized') promosBody.innerHTML = '<tr><td colspan="7" class="empty">লোড করা যায়নি</td></tr>';
  }
}

function renderPromos(promos) {
  if (!promos.length) {
    promosBody.innerHTML = '<tr><td colspan="7" class="empty">কোনো প্রোমো কোড নেই</td></tr>';
    return;
  }
  promosBody.innerHTML = promos.map(p => `
    <tr data-code="${p.code}">
      <td><strong>${p.code}</strong></td>
      <td>${p.type === 'percent' ? 'শতাংশ' : 'সরাসরি'}</td>
      <td>${p.type === 'percent' ? p.value + '%' : '৳' + p.value}</td>
      <td>${p.usedCount || 0}${p.maxUses ? ' / ' + p.maxUses : ''}</td>
      <td>${p.expiresAt ? new Date(p.expiresAt).toLocaleDateString('bn-BD') : '—'}</td>
      <td><span class="status-pill ${p.active ? '' : 'inactive'}">${p.active ? 'সক্রিয়' : 'বন্ধ'}</span></td>
      <td>
        <div class="row-actions">
          <button class="icon-btn ${p.active ? 'toggle-off' : 'toggle-on'}" data-action="toggle" data-code="${p.code}">${p.active ? 'বন্ধ করুন' : 'চালু করুন'}</button>
          <button class="icon-btn delete" data-action="delete" data-code="${p.code}">🗑️ ডিলিট</button>
        </div>
      </td>
    </tr>
  `).join('');
}

document.getElementById('addPromoBtn').addEventListener('click', async () => {
  const code = document.getElementById('promoCode').value.trim().toUpperCase();
  const type = document.getElementById('promoType').value;
  const value = document.getElementById('promoValue').value;
  const minOrder = document.getElementById('promoMinOrder').value;
  const maxDiscount = document.getElementById('promoMaxDiscount').value;
  const maxUses = document.getElementById('promoMaxUses').value;
  const expiresAt = document.getElementById('promoExpiry').value;

  promoMsgForm.textContent = '';
  promoMsgForm.className = 'form-msg';
  if (!code || value === '' || Number(value) <= 0) {
    promoMsgForm.textContent = 'কোড ও সঠিক ভ্যালু দিন';
    promoMsgForm.className = 'form-msg error';
    return;
  }
  try {
    const data = await api('/api/admin/promos', {
      method: 'POST',
      body: JSON.stringify({
        code, type, value: Number(value),
        minOrder: minOrder || null,
        maxDiscount: maxDiscount || null,
        maxUses: maxUses || null,
        expiresAt: expiresAt || null,
      }),
    });
    if (data.ok) {
      promoMsgForm.textContent = 'প্রোমো কোড তৈরি হয়েছে ✅';
      promoMsgForm.className = 'form-msg success';
      ['promoCode','promoValue','promoMinOrder','promoMaxDiscount','promoMaxUses','promoExpiry'].forEach(id => document.getElementById(id).value = '');
      loadPromos();
    } else {
      promoMsgForm.textContent = data.error || 'তৈরি করা যায়নি';
      promoMsgForm.className = 'form-msg error';
    }
  } catch (e) {}
});

promosBody.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const code = btn.dataset.code;
  if (btn.dataset.action === 'delete') {
    if (!confirm(`"${code}" প্রোমো কোডটি ডিলিট করতে চান?`)) return;
    await api('/api/admin/promos/' + encodeURIComponent(code), { method: 'DELETE' });
    loadPromos();
  } else if (btn.dataset.action === 'toggle') {
    const row = btn.closest('tr');
    const isActive = row.querySelector('.status-pill').textContent.trim() === 'সক্রিয়';
    await api('/api/admin/promos/' + encodeURIComponent(code), {
      method: 'PUT',
      body: JSON.stringify({ active: !isActive }),
    });
    loadPromos();
  }
});

/* ---------------- FINANCE ---------------- */
const financeStatsRow = document.getElementById('financeStatsRow');
const revenueChart = document.getElementById('revenueChart');
const topProductsBody = document.getElementById('topProductsBody');
const promoPerfBody = document.getElementById('promoPerfBody');

async function loadFinance() {
  try {
    const data = await api('/api/admin/finance');
    renderFinance(data.finance);
  } catch (e) {}
}

function renderFinance(f) {
  if (!f) return;
  financeStatsRow.innerHTML = `
    <div class="stat-card"><div class="label">মোট আয় (নিট)</div><div class="value">৳${f.netRevenue}</div></div>
    <div class="stat-card"><div class="label">মোট ছাড় দেওয়া হয়েছে</div><div class="value">৳${f.totalDiscount}</div></div>
    <div class="stat-card"><div class="label">গড় অর্ডার মূল্য</div><div class="value">৳${f.avgOrderValue}</div></div>
    <div class="stat-card"><div class="label">আজকের আয়</div><div class="value">৳${f.revenueToday}</div></div>
    <div class="stat-card"><div class="label">এই সপ্তাহের আয়</div><div class="value">৳${f.revenueThisWeek}</div></div>
    <div class="stat-card"><div class="label">এই মাসের আয়</div><div class="value">৳${f.revenueThisMonth}</div></div>
  `;

  const maxRev = Math.max(1, ...f.last7.map(d => d.revenue));
  revenueChart.innerHTML = f.last7.map(d => {
    const h = Math.max(3, Math.round((d.revenue / maxRev) * 130));
    const label = new Date(d.date).toLocaleDateString('bn-BD', { day: '2-digit', month: 'short' });
    return `
      <div class="bar-col">
        <div class="bar-value">৳${d.revenue}</div>
        <div class="bar" style="height:${h}px;"></div>
        <div class="bar-label">${label}</div>
      </div>
    `;
  }).join('');

  topProductsBody.innerHTML = f.topProducts.length
    ? f.topProducts.map(p => `<tr><td>${p.emoji || ''} ${p.name}</td><td>${p.units}</td><td>৳${p.revenue.toFixed(0)}</td></tr>`).join('')
    : '<tr><td colspan="3" class="empty">কোনো ডেটা নেই</td></tr>';

  promoPerfBody.innerHTML = f.promoPerformance.length
    ? f.promoPerformance.map(p => `<tr><td>${p.code}</td><td>${p.uses}</td><td>৳${p.totalDiscount.toFixed(0)}</td></tr>`).join('')
    : '<tr><td colspan="3" class="empty">কোনো প্রোমো ব্যবহার হয়নি</td></tr>';
}

// auto-refresh every 5s while dashboard is open
setInterval(() => {
  if (dashScreen.classList.contains('active')) {
    loadOrders();
    loadFinance();
  }
}, 5000);

// try to resume session on page load
if (getToken()) {
  showDash();
} else {
  showLogin();
}

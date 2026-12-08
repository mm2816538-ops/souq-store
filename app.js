import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.17.1/firebase-app.js';
import {
  getFirestore, collection, doc, getDoc, getDocs, addDoc,
  query, where, orderBy, limit, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/12.17.1/firebase-app-check.js';
import { firebaseConfig, appCheckSiteKey } from './firebase-config.js';

// حماية من الـ clickjacking (تحميل الموقع داخل iframe).
try { if (top !== self) top.location = self.location; } catch { document.documentElement.style.display = 'none'; }

const firebaseApp = initializeApp(firebaseConfig);
try {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  if (appCheckSiteKey && !String(appCheckSiteKey).startsWith('YOUR_')) {
    initializeAppCheck(firebaseApp, { provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
  }
} catch (e) { console.warn('App Check:', e); }
const db = getFirestore(firebaseApp);

const CLOUD = 'prp1oxzx';
const WILAYAS = ['أدرار','الشلف','الأغواط','أم البواقي','باتنة','بجاية','بسكرة','بشار','البليدة','البويرة','تمنراست','تبسة','تلمسان','تيارت','تيزي وزو','الجزائر','الجلفة','جيجل','سطيف','سعيدة','سكيكدة','سيدي بلعباس','عنابة','قالمة','قسنطينة','المدية','مستغانم','المسيلة','معسكر','ورقلة','وهران','البيض','إليزي','برج بوعريريج','بومرداس','الطارف','تندوف','تيسمسيلت','الوادي','خنشلة','سوق أهراس','تيبازة','ميلة','عين الدفلى','النعامة','عين تموشنت','غرداية','غليزان','تيميمون','برج باجي مختار','أولاد جلال','بني عباس','إن صالح','إن قزام','تقرت','جانت','المغير','المنيعة'];
const STATUS_LABEL = {
  new: '⏳ طلب جديد، بانتظار التأكيد', confirmed: '✅ تم تأكيد الطلب', shipped: '🚚 فـ الطريق إليك',
  delivered: '📦 تم التسليم', cancelled: '✖️ ملغى'
};

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = (s = '') => String(s).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
const money = v => Number(v || 0).toLocaleString('fr-DZ') + ' دج';
function toast(t) { const x = $('#toast'); if (!x) return; x.textContent = t; x.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => x.classList.remove('show'), 3000); }
function showLoading(on) { const x = $('#loadingOverlay'); if (x) x.hidden = !on; }
function img(url, w = 600, h = 600) {
  if (typeof url !== 'string' || !url.startsWith(`https://res.cloudinary.com/${CLOUD}/`)) return '';
  return url.replace('/upload/', `/upload/f_auto,q_auto,w_${w},h_${h},c_limit/`);
}
function normalizeDzPhone(p) { let s = String(p || '').replace(/[^\d+]/g, ''); if (s.startsWith('+')) s = s.slice(1); if (s.startsWith('00')) s = s.slice(2); if (s.startsWith('213')) return s; if (s.startsWith('0')) return '213' + s.slice(1); return '213' + s; }
// رقم جزائري محلي: 05/06/07 + 8 أرقام (يقبل +213 والمسافات). يرجع '' إذا غير صحيح.
function cleanDzMobile(p) {
  let s = String(p || '').replace(/[\s.\-()]/g, '');
  if (s.startsWith('+213')) s = '0' + s.slice(4); else if (s.startsWith('00213')) s = '0' + s.slice(5); else if (s.startsWith('213')) s = '0' + s.slice(3);
  return /^0[567]\d{8}$/.test(s) ? s : '';
}
function lsGet(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }

const DEFAULT_PHONE = '0557239883';
let settings = { storeName: 'متجري', deliveryFee: 0, freeFrom: 0, phone: DEFAULT_PHONE, whatsapp: '', messenger: '', deliveryFeeOffice: null, tiktok: '', facebook: '', instagram: '' };
let deliveryType = 'home';

// ---------- التواصل (واتساب / ماسنجر / هاتف) ----------
function contactPhone() { return settings.whatsapp || settings.phone || DEFAULT_PHONE; }
function waLink(text = '') { return `https://wa.me/${normalizeDzPhone(contactPhone())}${text ? '?text=' + encodeURIComponent(text) : ''}`; }
// الحقل فـ الإعدادات يقبل اسم المستخدم أو رابط الصفحة (facebook.com/xxx أو m.me/xxx)
function msLink() {
  let u = String(settings.messenger || '').trim();
  if (!u) return '';
  u = u.replace(/^https?:\/\/(www\.|m\.)?(facebook\.com|fb\.com|messenger\.com\/t|m\.me)\//i, '').split(/[?#]/)[0].replace(/\/+$/, '');
  return /^[A-Za-z0-9._-]{3,100}$/.test(u) ? `https://m.me/${u}` : '';
}
function prettyPhone(p) {
  const d = String(p || '').replace(/\D/g, ''), l = d.startsWith('213') ? '0' + d.slice(3) : d;
  return l.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4');
}
function setHref(sel, href) { const el = $(sel); if (!el) return; if (href) { el.href = href; el.hidden = false; } else el.hidden = true; }
function applyContacts() {
  const phone = contactPhone(), tel = `tel:+${normalizeDzPhone(phone)}`, ms = msLink();
  const wa = waLink('السلام عليكم، حبيت نسأل على منتوجاتكم');
  ['#heroWa', '#contactWa', '#fabWa', '#footerWa'].forEach(s => setHref(s, wa));
  ['#heroMs', '#contactMs', '#fabMs'].forEach(s => setHref(s, ms));
  ['#heroCall', '#contactCall', '#footerCall'].forEach(s => setHref(s, tel));
  $$('.phone-text').forEach(e => { e.textContent = prettyPhone(phone); });
  const cl = $('#contactLine'); if (cl) cl.textContent = `اتصل بينا: ${prettyPhone(phone)}`;
}
let products = [];
const productMap = new Map();
let cart = lsGet('souq_cart', []);      // [{id, qty}]
let activeCategory = '';
let lastSubmit = 0, sending = false;

// ---------- الإعدادات ----------
async function loadSettings() {
  try {
    const s = await getDoc(doc(db, 'settings', 'store'));
    if (s.exists()) settings = { ...settings, ...s.data() };
  } catch (e) { console.warn('settings:', e); }
  applySettings();
}
function applySettings() {
  const name = settings.storeName || 'متجري';
  $('#storeName').textContent = name;
  $('#brandIcon').textContent = name.trim().charAt(0) || 'س';
  document.title = `${name} | متجر إلكتروني`;
  if (settings.tagline) $('#storeTagline').textContent = settings.tagline;
  if (settings.heroTitle) $('#heroTitle').textContent = settings.heroTitle;
  if (settings.heroText) $('#heroText').textContent = settings.heroText;
  $('#footerText').textContent = settings.footer || `© ${name}`;
  const logo = $('#heroLogo'); if (logo) logo.textContent = name.trim().charAt(0) || 'س';
  const lu = img(settings.logo, 160, 160);
  if (lu) {
    for (const el of [$('#brandIcon'), logo]) if (el) { el.textContent = ''; const i = document.createElement('img'); i.src = lu; i.alt = name; el.appendChild(i); el.classList.add('has-logo'); }
    const fav = document.querySelector('link[rel=icon]'); if (fav) fav.href = lu;
  }
  applyContacts(); renderSocial(); loadPixels();
}
// ---------- البكسل (Meta / TikTok): يتحمّل غير إذا التاجر حط المعرّف فـ الإعدادات ----------
let pixelsLoaded = false;
function loadPixels() {
  if (pixelsLoaded) return; pixelsLoaded = true;
  const meta = String(settings.metaPixel || '').trim(), tt = String(settings.tiktokPixel || '').trim();
  try {
    if (/^\d{8,20}$/.test(meta)) {
      const n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!window._fbq) window._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      const s = document.createElement('script'); s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js'; document.head.appendChild(s);
      n('init', meta); n('track', 'PageView');
    }
    if (/^[A-Za-z0-9]{10,30}$/.test(tt)) {
      const t = window.ttq = window.ttq || []; window.TiktokAnalyticsObject = 'ttq';
      ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie'].forEach(m => { t[m] = function () { t.push([m].concat([].slice.call(arguments, 0))); }; });
      const s = document.createElement('script'); s.async = true; s.src = `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(tt)}&lib=ttq`; document.head.appendChild(s);
      t.page();
    }
  } catch (e) { console.warn('pixel:', e); }
}
// ev: ViewContent | AddToCart | InitiateCheckout | Purchase
function trackPx(ev, { ids = [], name = '', value = 0, qty = 1 } = {}) {
  try {
    if (window.fbq) window.fbq('track', ev, { content_ids: ids, content_name: name, content_type: 'product', value, currency: 'DZD', num_items: qty });
    if (window.ttq) window.ttq.track(ev === 'Purchase' ? 'PlaceAnOrder' : ev, { content_id: ids[0] || '', content_name: name, content_type: 'product', value, currency: 'DZD', quantity: qty });
  } catch { }
}
function baseFee(type = deliveryType) {
  const home = Number(settings.deliveryFee) || 0;
  if (type === 'office' && settings.deliveryFeeOffice != null && settings.deliveryFeeOffice !== '') return Number(settings.deliveryFeeOffice) || 0;
  return home;
}
function deliveryFeeFor(subtotal, type = deliveryType) {
  const free = Number(settings.freeFrom) || 0;
  return free > 0 && subtotal >= free ? 0 : baseFee(type);
}
// روابط التواصل الاجتماعي (تظهر غير اللي عمّرهم التاجر)
function socialUrl(kind, v) {
  v = String(v || '').trim(); if (!v) return '';
  if (/^https:\/\//i.test(v)) return v.length <= 200 ? v : '';
  if (/^http:\/\//i.test(v)) return '';
  const u = v.replace(/^@/, '');
  if (!/^[A-Za-z0-9._-]{2,60}$/.test(u)) return /^(www\.)?(tiktok|facebook|instagram)\.com\//i.test(v) ? 'https://' + v.replace(/^www\./i, 'www.') : '';
  return kind === 'tiktok' ? `https://www.tiktok.com/@${u}` : kind === 'instagram' ? `https://instagram.com/${u}` : `https://facebook.com/${u}`;
}
function renderSocial() {
  const defs = [['tiktok', '🎵', 'تيكتوك'], ['facebook', '📘', 'فيسبوك'], ['instagram', '📸', 'إنستغرام']];
  const html = defs.map(([k, ico, label]) => { const u = socialUrl(k, settings[k]); return u ? `<a class="social-link ${k}" href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="${label}">${ico} <span>${label}</span></a>` : ''; }).join('');
  ['#socialRow', '#footerSocial'].forEach(s => { const el = $(s); if (el) { el.innerHTML = html; el.hidden = !html; } });
}

// ---------- المنتوجات ----------
async function loadProducts() {
  try {
    const snap = await getDocs(query(collection(db, 'products'), where('active', '==', true), orderBy('createdAt', 'desc'), limit(300)));
    products = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    productMap.clear(); products.forEach(p => productMap.set(p.id, p));
  } catch (e) {
    console.error(e);
    toast(e?.code === 'failed-precondition' ? '⚙️ يلزم فهرس Firestore: افتح Console وانقر الرابط.' : 'تعذر تحميل المنتوجات.');
  }
  renderChips(); renderProducts(); renderCartBadge();
}
const inStock = p => p.stock == null || Number(p.stock) > 0;

function renderChips() {
  const cats = [...new Set(products.map(p => p.category).filter(Boolean))];
  const el = $('#categoryChips');
  el.hidden = !cats.length;
  el.innerHTML = cats.length ? [''].concat(cats).map(c => `<button type="button" class="chip${c === activeCategory ? ' on' : ''}" data-cat="${esc(c)}">${c ? esc(c) : 'الكل'}</button>`).join('') : '';
  $$('#categoryChips .chip').forEach(b => b.onclick = () => { activeCategory = b.dataset.cat; renderChips(); renderProducts(); });
}
function productCard(p) {
  const im = img(p.images?.[0], 500, 500);
  const off = p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  return `<article class="listing" data-id="${esc(p.id)}"><div class="listing-img">
    ${im ? `<img src="${esc(im)}" alt="${esc(p.name)}" loading="lazy" decoding="async">` : '<span>🛍️</span>'}
    ${off ? `<span class="off-badge">-${off}%</span>` : ''}
    ${!inStock(p) ? '<span class="soldout">نفدت الكمية</span>' : ''}
    <button class="qa" data-add="${esc(p.id)}" aria-label="أضف للسلة" title="أضف للسلة" ${inStock(p) ? '' : 'disabled'}>＋</button></div>
    <div class="listing-body">${p.category ? `<div class="meta">${esc(p.category)}</div>` : ''}<div class="listing-title">${esc(p.name)}</div>
    <div class="price-row"><span class="price">${money(p.price)}</span>${p.oldPrice > p.price ? `<s class="old-price">${money(p.oldPrice)}</s>` : ''}</div></div></article>`;
}
function renderProducts() {
  const q = ($('#globalSearch').value || '').trim().toLowerCase();
  let arr = products.filter(p => (!activeCategory || p.category === activeCategory) && (!q || `${p.name} ${p.category || ''} ${p.description || ''}`.toLowerCase().includes(q)));
  const sort = $('#sortResults').value;
  if (sort === 'low') arr = [...arr].sort((a, b) => a.price - b.price);
  else if (sort === 'high') arr = [...arr].sort((a, b) => b.price - a.price);
  $('#resultCount').textContent = `${arr.length} منتوج`;
  const el = $('#productGrid');
  el.innerHTML = arr.length ? arr.map(productCard).join('') : `<div class="empty">${products.length ? 'ما لقيناش منتوجات مطابقة.' : 'المتجر قيد التجهيز، رجع قريب 🙏'}</div>`;
  $$('#productGrid .listing').forEach(c => c.onclick = () => openProduct(c.dataset.id));
  $$('#productGrid [data-add]').forEach(b => b.onclick = e => { e.stopPropagation(); addToCart(b.dataset.add, 1); });
}

// ---------- تفاصيل المنتج ----------
function openProduct(id) {
  const p = productMap.get(id); if (!p) return;
  const imgs = (p.images || []).map(u => img(u, 1000, 1000)).filter(Boolean);
  const off = p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  $('#productContent').innerHTML = `
    ${imgs.length ? `<div class="gallery-main"><img id="mainImg" src="${esc(imgs[0])}" alt="${esc(p.name)}"></div>` : '<div class="gallery-main">🛍️</div>'}
    ${imgs.length > 1 ? `<div class="gal-thumbs">${imgs.map((u, i) => `<button type="button" class="gal-thumb${i ? '' : ' on'}" data-img="${esc(u)}"><img src="${esc(img(p.images[i], 120, 120))}" alt=""></button>`).join('')}</div>` : ''}
    <div class="meta">${esc(p.category || '')}</div>
    <h2>${esc(p.name)}</h2>
    <div class="detail-price">${money(p.price)} ${off ? `<s class="old-price">${money(p.oldPrice)}</s> <span class="off-inline">-${off}%</span>` : ''}</div>
    <p style="line-height:1.8;white-space:pre-line">${esc(p.description || '')}</p>
    ${inStock(p) && (p.sizes?.length || p.colors?.length) ? `<div class="opt-wrap">
      ${p.sizes?.length ? `<div class="opt-group" data-opt="size"><b>المقاس:</b><div class="opt-chips">${p.sizes.map(x => `<button type="button" class="opt-chip" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>` : ''}
      ${p.colors?.length ? `<div class="opt-group" data-opt="color"><b>اللون:</b><div class="opt-chips">${p.colors.map(x => `<button type="button" class="opt-chip" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>` : ''}</div>` : ''}
    ${inStock(p) ? `<div class="qty-row"><b>الكمية:</b><div class="qty"><button type="button" id="qMinus">−</button><span id="qVal">1</span><button type="button" id="qPlus">＋</button></div>${p.stock != null ? `<small class="muted">متوفر: ${Number(p.stock)}</small>` : ''}</div>
    <div class="detail-actions"><button class="primary" id="addBtn">🛒 أضف للسلة</button><button class="secondary" id="buyBtn">⚡ اطلب الآن</button></div>`
      : '<div class="notice notice-warning">هذا المنتوج نفدت كميتو حالياً.</div>'}
    <div class="contact-row"><a class="btn-wa" id="pdWa" target="_blank" rel="noopener">💬 اسأل عن هذا المنتوج</a><a class="btn-ms" id="pdMs" target="_blank" rel="noopener" hidden>🗨️ ماسنجر</a></div>`;
  setHref('#pdWa', waLink(`السلام عليكم، حبيت نسأل على: ${p.name} (${money(p.price)})\n${location.origin}${location.pathname}?product=${id}`));
  setHref('#pdMs', msLink());
  let qty = 1; const max = p.stock != null ? Number(p.stock) : 99;
  const chosen = {};
  $$('#productContent .opt-group').forEach(g => g.querySelectorAll('.opt-chip').forEach(c => c.onclick = () => {
    chosen[g.dataset.opt] = c.dataset.v; g.classList.remove('missing');
    g.querySelectorAll('.opt-chip').forEach(x => x.classList.toggle('on', x === c));
  }));
  const pick = () => {
    for (const g of $$('#productContent .opt-group')) if (!chosen[g.dataset.opt]) { g.classList.add('missing'); toast(g.dataset.opt === 'size' ? 'اختار المقاس من فضلك' : 'اختار اللون من فضلك'); return null; }
    return { size: chosen.size || '', color: chosen.color || '' };
  };
  $$('#productContent .gal-thumb').forEach(t => t.onclick = () => { $('#mainImg').src = t.dataset.img; $$('#productContent .gal-thumb').forEach(x => x.classList.toggle('on', x === t)); });
  $('#qMinus') && ($('#qMinus').onclick = () => { qty = Math.max(1, qty - 1); $('#qVal').textContent = qty; });
  $('#qPlus') && ($('#qPlus').onclick = () => { qty = Math.min(max, qty + 1); $('#qVal').textContent = qty; });
  $('#addBtn') && ($('#addBtn').onclick = () => { const o = pick(); if (!o) return; addToCart(id, qty, false, o); $('#productModal').hidden = true; });
  $('#buyBtn') && ($('#buyBtn').onclick = () => { const o = pick(); if (!o) return; addToCart(id, qty, true, o); $('#productModal').hidden = true; openCheckout(); });
  $('#productModal').hidden = false;
  trackPx('ViewContent', { ids: [id], name: p.name, value: p.price });
}

// ---------- السلة ----------
function saveCart() { lsSet('souq_cart', cart); renderCartBadge(); }
const lineKey = l => `${l.id}|${l.size || ''}|${l.color || ''}`;
function cartLines() {
  return cart.map(l => ({ p: productMap.get(l.id), qty: l.qty, size: l.size || '', color: l.color || '', key: lineKey(l) })).filter(l => l.p && inStock(l.p)).map(l => ({ ...l, qty: Math.min(l.qty, l.p.stock != null ? Number(l.p.stock) : 99) }));
}
function addToCart(id, qty = 1, silent = false, opts = null) {
  const p = productMap.get(id); if (!p || !inStock(p)) return;
  if (!opts && (p.sizes?.length || p.colors?.length)) { toast('اختار المقاس/اللون الأول'); openProduct(id); return; }
  const max = p.stock != null ? Number(p.stock) : 99;
  const size = opts?.size || '', color = opts?.color || '';
  const line = cart.find(l => lineKey(l) === `${id}|${size}|${color}`);
  if (!line && cart.length >= 10) { toast('السلة وصلت الحد الأقصى (10 منتوجات مختلفة).'); return; }
  if (line) line.qty = Math.min(max, line.qty + qty); else cart.push({ id, qty: Math.min(max, qty), size, color });
  trackPx('AddToCart', { ids: [id], name: p.name, value: p.price * qty, qty });
  saveCart();
  if (!silent) toast('تمت الإضافة للسلة 🛒');
}
function renderCartBadge() {
  const n = cartLines().reduce((s, l) => s + l.qty, 0);
  const b = $('#cartBadge'); b.textContent = n; b.hidden = !n;
}
function totals() {
  const subtotal = cartLines().reduce((s, l) => s + l.p.price * l.qty, 0);
  const deliveryFee = subtotal ? deliveryFeeFor(subtotal) : 0;
  return { subtotal, deliveryFee, total: subtotal + deliveryFee };
}
function summaryHtml() {
  const t = totals();
  return `<div class="sum-row"><span>المجموع</span><b>${money(t.subtotal)}</b></div>
    <div class="sum-row"><span>التوصيل ${deliveryType === 'office' ? '(للمكتب)' : '(للمنزل)'}</span><b>${t.deliveryFee ? money(t.deliveryFee) : 'مجاني'}</b></div>
    <div class="sum-row total"><span>الإجمالي</span><b>${money(t.total)}</b></div>
    ${Number(settings.freeFrom) > 0 && t.subtotal < settings.freeFrom ? `<small class="muted">توصيل مجاني من ${money(settings.freeFrom)}</small>` : ''}`;
}
function openCart() {
  const lines = cartLines();
  $('#cartItems').innerHTML = lines.length ? lines.map(({ p, qty, size, color, key }) => `<div class="cart-line">
    <img src="${esc(img(p.images?.[0], 120, 120))}" alt="">
    <div class="cart-info"><b>${esc(p.name)}</b>${size || color ? `<small class="muted">${[size && 'المقاس: ' + esc(size), color && 'اللون: ' + esc(color)].filter(Boolean).join(' • ')}</small>` : ''}<span>${money(p.price)}</span></div>
    <div class="qty small"><button type="button" data-dec="${esc(key)}">−</button><span>${qty}</span><button type="button" data-inc="${esc(key)}">＋</button></div>
    <button type="button" class="small-btn danger" data-rm="${esc(key)}" aria-label="حذف">🗑️</button></div>`).join('') : '<div class="empty small-empty">السلة فارغة.</div>';
  $('#cartSummary').innerHTML = lines.length ? summaryHtml() : '';
  $$('#cartItems .cart-line img').forEach(i => i.addEventListener('error', () => { i.style.visibility = 'hidden'; }, { once: true }));
  $('#checkoutBtn').hidden = !lines.length;
  $$('#cartItems [data-inc]').forEach(b => b.onclick = () => { const l = cart.find(x => lineKey(x) === b.dataset.inc); if (l) { addToCart(l.id, 1, true, { size: l.size, color: l.color }); openCart(); } });
  $$('#cartItems [data-dec]').forEach(b => b.onclick = () => { const l = cart.find(x => lineKey(x) === b.dataset.dec); if (l) { l.qty--; if (l.qty < 1) cart = cart.filter(x => x !== l); saveCart(); openCart(); } });
  $$('#cartItems [data-rm]').forEach(b => b.onclick = () => { cart = cart.filter(x => lineKey(x) !== b.dataset.rm); saveCart(); openCart(); });
  $('#cartModal').hidden = false;
}

// ---------- الطلب ----------
function openCheckout() {
  if (!cartLines().length) { toast('السلة فارغة'); return; }
  $('#cartModal').hidden = true;
  const feeTxt = t => { const sub = cartLines().reduce((s, l) => s + l.p.price * l.qty, 0); const f = deliveryFeeFor(sub, t); return f ? `— ${money(f)}` : '— مجاني'; };
  const refreshFees = () => { $('#feeHomeTxt').textContent = feeTxt('home'); $('#feeOfficeTxt').textContent = feeTxt('office'); $('#checkoutSummary').innerHTML = summaryHtml(); };
  deliveryType = 'home'; $$('#checkoutForm [name=deliveryType]').forEach(r => { r.checked = r.value === 'home'; r.onchange = () => { if (r.checked) { deliveryType = r.value; refreshFees(); } }; });
  refreshFees();
  { const ls = cartLines(); trackPx('InitiateCheckout', { ids: ls.map(l => l.p.id), value: ls.reduce((s, l) => s + l.p.price * l.qty, 0), qty: ls.reduce((s, l) => s + l.qty, 0) }); }
  const saved = lsGet('souq_customer', null);
  const f = $('#checkoutForm');
  if (saved) for (const k of ['customerName', 'phone', 'wilaya', 'city', 'address']) if (saved[k] && f.elements[k]) f.elements[k].value = saved[k];
  $('#checkoutModal').hidden = false;
}
$('#checkoutForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  if (f.get('website') || sending) return;
  if (Date.now() - lastSubmit < 20000) { toast('⏳ انتظر شوية قبل طلب جديد.'); return; }
  const recent = lsGet('souq_ts', []).filter(t => Date.now() - t < 3600000);
  if (recent.length >= 3) { toast('وصلت الحد الأقصى للطلبات فـ الساعة. اتصل بينا مباشرة 📞'); return; }
  const lines = cartLines(); if (!lines.length) { toast('السلة فارغة'); return; }
  const t = totals();
  const order = {
    customerName: String(f.get('customerName') || '').trim().slice(0, 80), phone: cleanDzMobile(f.get('phone')),
    wilaya: String(f.get('wilaya') || ''), city: String(f.get('city') || '').trim(),
    address: String(f.get('address') || '').trim(), note: String(f.get('note') || '').trim(),
    deliveryType,
    items: lines.map(l => ({ id: l.p.id, name: l.p.name, price: l.p.price, qty: l.qty, image: l.p.images?.[0] || '', ...(l.size ? { size: l.size } : {}), ...(l.color ? { color: l.color } : {}) })),
    subtotal: t.subtotal, deliveryFee: t.deliveryFee, total: t.total,
    status: 'new', createdAt: serverTimestamp()
  };
  if (!order.phone) { toast('رقم الهاتف غير صحيح (مثال: 0550 12 34 56)'); return; }
  if (!WILAYAS.includes(order.wilaya)) { toast('اختار الولاية'); return; }
  try {
    sending = true; showLoading(true);
    const ref = await addDoc(collection(db, 'orders'), order);
    lastSubmit = Date.now(); lsSet('souq_ts', [...recent, lastSubmit]);
    trackPx('Purchase', { ids: order.items.map(i => i.id), value: order.total, qty: order.items.reduce((s, i) => s + i.qty, 0) });
    lsSet('souq_customer', { customerName: order.customerName, phone: order.phone, wilaya: order.wilaya, city: order.city, address: order.address });
    lsSet('souq_orders', [ref.id, ...lsGet('souq_orders', [])].slice(0, 30));
    cart = []; saveCart(); e.target.reset(); deliveryType = 'home';
    $('#checkoutModal').hidden = true;
    $('#successCode').textContent = ref.id;
    setHref('#successWa', waLink(`السلام عليكم، دخلت طلب رقم ${ref.id} باسم ${order.customerName}`));
    setHref('#successMs', msLink());
    $('#successModal').hidden = false;
  } catch (err) {
    console.error(err);
    toast(err.code === 'permission-denied' ? 'تعذر إرسال الطلب: تأكد من المعلومات.' : 'فشل إرسال الطلب، حاول مجدداً.');
  } finally { sending = false; showLoading(false); }
});

// ---------- التتبع ----------
async function renderTrack(extraId) {
  const ids = [...new Set([extraId, ...lsGet('souq_orders', [])].filter(Boolean))];
  if (extraId) lsSet('souq_orders', ids.slice(0, 30));
  const el = $('#trackList');
  if (!ids.length) { el.innerHTML = '<div class="empty">ما عندك حتى طلب بعد.</div>'; return; }
  el.innerHTML = '<div class="empty">جاري التحميل...</div>';
  const rows = await Promise.all(ids.map(async id => { try { const s = await getDoc(doc(db, 'orders', id)); return s.exists() ? { id, ...s.data() } : null; } catch { return null; } }));
  const ok = rows.filter(Boolean);
  el.innerHTML = ok.length ? ok.map(o => `<div class="tracking-item"><b>طلب #${esc(o.id)}</b>
    <span class="tracking-status status-pending" style="margin-right:8px">${STATUS_LABEL[o.status] || esc(o.status)}</span>
    <div class="meta" style="margin-top:6px">${o.createdAt?.seconds ? new Date(o.createdAt.seconds * 1000).toLocaleString('ar-DZ') : ''} • ${money(o.total)}</div>
    <div class="meta">${(o.items || []).map(i => `${esc(i.name)}${i.size || i.color ? ` (${[i.size, i.color].filter(Boolean).map(esc).join('/')})` : ''} ×${Number(i.qty)}`).join('، ')}</div></div>`).join('') : '<div class="empty">ما لقيناش الطلب.</div>';
}
$('#trackForm').addEventListener('submit', e => { e.preventDefault(); const id = $('#trackInput').value.trim(); if (/^[A-Za-z0-9]{10,40}$/.test(id)) { $('#trackInput').value = ''; renderTrack(id); } else toast('رقم الطلب غير صحيح'); });

// ---------- التنقل والواجهة ----------
function go(view) {
  $$('.view').forEach(v => v.classList.remove('active'));
  ($(`#${view}View`) || $('#homeView')).classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  $$('.mobile-nav button[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  if (view === 'track') renderTrack();
}
$$('[data-view]').forEach(b => b.addEventListener('click', () => go(b.dataset.view)));
$('#cartBtn').onclick = openCart; $('#navCart').onclick = openCart;
$('#checkoutBtn').onclick = openCheckout;
$('#navSearch').onclick = () => { go('home'); $('#heroSearch').focus(); };
$$('[data-close-product]').forEach(x => x.addEventListener('click', () => { $('#productModal').hidden = true; }));
$$('[data-close-cart]').forEach(x => x.addEventListener('click', () => { $('#cartModal').hidden = true; }));
$$('[data-close-checkout]').forEach(x => x.addEventListener('click', () => { $('#checkoutModal').hidden = true; }));
$$('[data-close-success]').forEach(x => x.addEventListener('click', () => { $('#successModal').hidden = true; go('track'); }));
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') [...$$('.modal')].filter(m => !m.hidden).pop()?.querySelector('.modal-backdrop')?.click(); });

function syncSearch(v) { $('#globalSearch').value = v; $('#heroSearch').value = v; $('#clearSearch').hidden = !v; renderProducts(); }
$('#globalSearch').addEventListener('input', e => { go('home'); syncSearch(e.target.value); });
$('#heroSearch').addEventListener('input', e => syncSearch(e.target.value));
$('#heroSearchBtn').onclick = () => syncSearch($('#heroSearch').value);
$('#clearSearch').onclick = () => syncSearch('');
$('#sortResults').addEventListener('change', renderProducts);

$('#checkoutWilaya').innerHTML = '<option value="">اختار الولاية</option>' + WILAYAS.map(w => `<option>${esc(w)}</option>`).join('');

if (localStorage.getItem('darkMode') === 'true') document.documentElement.setAttribute('data-theme', 'dark');
$('#darkModeToggle').onclick = () => {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  try { localStorage.setItem('darkMode', !dark); } catch { }
  document.documentElement.setAttribute('data-theme', !dark ? 'dark' : '');
};

window.addEventListener('load', () => { if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW:', e)); });

(async () => {
  applyContacts();
  await Promise.all([loadSettings(), loadProducts()]);
  const p = new URLSearchParams(location.search);
  if (p.get('view') === 'track') go('track');
  if (p.get('product') && productMap.has(p.get('product'))) openProduct(p.get('product'));
})();

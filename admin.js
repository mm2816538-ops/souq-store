import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.17.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.17.1/firebase-auth.js';
import {
  getFirestore, collection, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, query, orderBy, limit,
  onSnapshot, serverTimestamp, writeBatch, increment
} from 'https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/12.17.1/firebase-app-check.js';
import { firebaseConfig, appCheckSiteKey } from './firebase-config.js';

// ⚠️ فقط هذا الإيميل يدخل للوحة. لازم يبقى مطابق لـ adminEmail() فـ firestore.rules.
const ADMIN_EMAIL = '111aez333@gmail.com';
const CLOUD = 'prp1oxzx', PRESET = 'Storedz';

try { if (top !== self) top.location = self.location; } catch { document.documentElement.style.display = 'none'; }
const firebaseApp = initializeApp(firebaseConfig);
try {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  if (appCheckSiteKey && !String(appCheckSiteKey).startsWith('YOUR_')) {
    initializeAppCheck(firebaseApp, { provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
  }
} catch (e) { console.warn('App Check:', e); }
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
const googleProvider = new GoogleAuthProvider();

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = (s = '') => String(s).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
const money = v => Number(v || 0).toLocaleString('fr-DZ') + ' دج';
function toast(t) { const x = $('#toast'); if (!x) return; x.textContent = t; x.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => x.classList.remove('show'), 3000); }
function showLoading(on) { const x = $('#loadingOverlay'); if (x) x.hidden = !on; }
function fmtDate(ts) { try { return ts?.seconds ? new Date(ts.seconds * 1000).toLocaleString('ar-DZ') : '—'; } catch { return '—'; } }
function thumb(u, w = 120) { return typeof u === 'string' && u.startsWith(`https://res.cloudinary.com/${CLOUD}/`) ? u.replace('/upload/', `/upload/f_auto,q_auto,w_${w},h_${w},c_fill/`) : ''; }

const STATUS_LABEL = { new: '⏳ جديد', confirmed: '✅ مؤكد', shipped: '🚚 فـ الطريق', delivered: '📦 مسلّم', cancelled: '✖️ ملغى' };

let orders = [], products = [], unsub = [];
let orderSearch = '', orderStatus = '', productSearch = '';
let formImages = [];

// ---------- الدخول ----------
const show = v => { $('#gateView').hidden = v !== 'gate'; $('#deniedView').hidden = v !== 'denied'; $('#dashboardView').hidden = v !== 'dash'; };
$('#adminLoginBtn').onclick = async () => {
  try { await signInWithPopup(auth, googleProvider); }
  catch (e) { if (e.code !== 'auth/popup-closed-by-user') toast('تعذر تسجيل الدخول: ' + e.code); }
};
$('#adminLogoutBtn').onclick = () => signOut(auth);
$('#dashLogoutBtn').onclick = () => signOut(auth);

onAuthStateChanged(auth, user => {
  unsub.forEach(u => u()); unsub = [];
  if (!user) { show('gate'); $('#gateStatus').textContent = 'لم تسجل الدخول بعد.'; return; }
  if (user.email !== ADMIN_EMAIL || !user.emailVerified) { show('denied'); return; }
  show('dash');
  unsub.push(onSnapshot(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(300)), s => { orders = s.docs.map(d => ({ id: d.id, ...d.data() })); renderAll(); }, e => { console.error(e); toast('تعذر تحميل الطلبات'); }));
  unsub.push(onSnapshot(collection(db, 'products'), s => { products = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)); renderAll(); }, e => { console.error(e); toast('تعذر تحميل المنتوجات'); }));
  loadSettings();
});

// ---------- التبويبات ----------
$$('.admin-tabs button').forEach(b => b.onclick = () => {
  $$('.admin-tabs button').forEach(x => x.classList.toggle('on', x === b));
  $$('.admin-pane').forEach(p => p.classList.toggle('on', p.id === 'pane-' + b.dataset.tab));
});
$('#orderSearch').addEventListener('input', e => { orderSearch = e.target.value; renderOrders(); });
$('#orderStatus').addEventListener('change', e => { orderStatus = e.target.value; renderOrders(); });
$('#productSearch').addEventListener('input', e => { productSearch = e.target.value; renderProducts(); });

function renderAll() {
  $('#statNew').textContent = orders.filter(o => o.status === 'new').length;
  $('#statOrders').textContent = orders.length;
  $('#statProducts').textContent = products.length;
  $('#statSales').textContent = money(orders.filter(o => o.status === 'delivered').reduce((s, o) => s + (Number(o.total) || 0), 0));
  $('#catList').innerHTML = [...new Set(products.map(p => p.category).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('');
  renderOrders(); renderProducts();
}

// ---------- الطلبيات ----------
function renderOrders() {
  const q = orderSearch.trim().toLowerCase();
  const list = orders.filter(o => (!orderStatus || o.status === orderStatus) &&
    (!q || `${o.id} ${o.customerName} ${o.phone} ${o.wilaya} ${o.city || ''} ${o.address}`.toLowerCase().includes(q)));
  $('#orderList').innerHTML = list.length ? list.map(o => {
    const items = (o.items || []).map(i => {
      const cur = products.find(p => p.id === i.id);
      const mismatch = cur && Number(cur.price) !== Number(i.price);
      const opt = [i.size && `المقاس: ${esc(i.size)}`, i.color && `اللون: ${esc(i.color)}`].filter(Boolean).join(' • ');
      return `<div>• ${esc(i.name)}${opt ? ` <b>(${opt})</b>` : ''} ×${Number(i.qty)} — ${money(i.price)}${mismatch ? ` <span class="badge-flag">⚠️ السعر الحالي ${money(cur.price)}</span>` : ''}</div>`;
    }).join('');
    const calc = (o.items || []).reduce((s, i) => s + Number(i.price) * Number(i.qty), 0);
    const bad = calc !== Number(o.subtotal);
    const a = (st, label, cls = '') => `<button class="small-btn ${cls}" data-st="${esc(o.id)}" data-to="${st}">${label}</button>`;
    return `<div class="order-card ${o.status === 'new' ? 'is-new' : ''}">
      <h3>#${esc(o.id.slice(0, 8))}… <span class="tracking-status status-pending">${STATUS_LABEL[o.status] || esc(o.status)}</span></h3>
      <div class="row muted">🕒 ${fmtDate(o.createdAt)}</div>
      <div class="row">👤 <b>${esc(o.customerName)}</b> • 📞 <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a>
        • <a target="_blank" rel="noopener" href="https://wa.me/${waNum(o.phone)}">🟢 واتساب</a></div>
      <div class="row">📍 ${esc(o.wilaya)}${o.city ? ' - ' + esc(o.city) : ''} • ${esc(o.address)}</div>
      ${o.note ? `<div class="row">📝 ${esc(o.note)}</div>` : ''}
      <div class="order-items">${items}</div>
      <div class="row">🚚 ${o.deliveryType === 'office' ? '🏢 توصيل للمكتب' : '🏠 توصيل للمنزل'}</div>
      <div class="row">المجموع ${money(o.subtotal)} + توصيل ${money(o.deliveryFee)} = <b>${money(o.total)}</b></div>
      ${bad ? '<div class="badge-flag">⚠️ المجموع ما يطابقش الأسعار المسجّلة، راجع الطلب</div>' : ''}
      <div class="admin-item-actions">
        ${o.status === 'new' ? a('confirmed', '✅ تأكيد', 'success') : ''}
        ${o.status === 'confirmed' ? a('shipped', '🚚 تم الشحن') : ''}
        ${['confirmed', 'shipped'].includes(o.status) ? a('delivered', '📦 تم التسليم', 'success') : ''}
        ${['new', 'confirmed', 'shipped'].includes(o.status) ? a('cancelled', '✖️ إلغاء', 'danger') : ''}
        <button class="small-btn danger" data-del-order="${esc(o.id)}">🗑️ حذف</button>
      </div></div>`;
  }).join('') : '<div class="empty small-empty">ما كاش طلبات.</div>';
  $$('[data-st]').forEach(b => b.onclick = () => setOrderStatus(b.dataset.st, b.dataset.to));
  $$('[data-del-order]').forEach(b => b.onclick = async () => {
    if (!confirm('حذف هذا الطلب نهائياً؟')) return;
    try { await deleteDoc(doc(db, 'orders', b.dataset.delOrder)); toast('تم الحذف ✅'); } catch { toast('تعذر الحذف'); }
  });
}
function waNum(p) { let s = String(p || '').replace(/[^\d+]/g, ''); if (s.startsWith('+')) s = s.slice(1); if (s.startsWith('00')) s = s.slice(2); if (s.startsWith('213')) return s; if (s.startsWith('0')) return '213' + s.slice(1); return '213' + s; }

// المخزون: ينقص عند التأكيد، ويرجع إذا اتلغى طلب مؤكد/مشحون
async function setOrderStatus(id, to) {
  const o = orders.find(x => x.id === id); if (!o) return;
  if (to === 'cancelled' && !confirm('إلغاء الطلب؟')) return;
  showLoading(true);
  try {
    const b = writeBatch(db);
    b.update(doc(db, 'orders', id), { status: to, updatedAt: serverTimestamp() });
    const dec = o.status === 'new' && to === 'confirmed', inc = ['confirmed', 'shipped'].includes(o.status) && to === 'cancelled';
    if (dec || inc) (o.items || []).forEach(i => {
      const p = products.find(z => z.id === i.id);
      if (p && p.stock != null) b.update(doc(db, 'products', p.id), { stock: increment(dec ? -Number(i.qty) : Number(i.qty)) });
    });
    await b.commit();
    toast('تم تحديث الطلب ✅');
  } catch (e) { console.error(e); toast('تعذر التحديث'); }
  finally { showLoading(false); }
}

// ---------- المنتوجات ----------
function renderProducts() {
  const q = productSearch.trim().toLowerCase();
  const list = q ? products.filter(p => `${p.name} ${p.category || ''}`.toLowerCase().includes(q)) : products;
  $('#productList').innerHTML = list.length ? list.map(p => `<div class="prod-row">
    ${thumb(p.images?.[0]) ? `<img src="${esc(thumb(p.images[0]))}" alt="">` : '<img alt="" style="visibility:hidden">'}
    <div class="grow ${p.active ? '' : 'off'}"><b>${esc(p.name)}</b>
      <div class="meta">${money(p.price)}${p.category ? ' • ' + esc(p.category) : ''} • المخزون: ${p.stock == null ? '∞' : Number(p.stock)} ${p.active ? '' : '• 🙈 مخفي'}</div></div>
    <div class="admin-item-actions" style="margin:0">
      <button class="small-btn" data-edit="${esc(p.id)}">✏️</button>
      <button class="small-btn" data-toggle="${esc(p.id)}">${p.active ? '🙈 إخفاء' : '👁️ إظهار'}</button>
      <button class="small-btn danger" data-del="${esc(p.id)}">🗑️</button>
    </div></div>`).join('') : '<div class="empty small-empty">ما زدتش منتوجات بعد. استعمل الفورم لفوق ☝️</div>';
  $$('[data-edit]').forEach(b => b.onclick = () => editProduct(b.dataset.edit));
  $$('[data-toggle]').forEach(b => b.onclick = async () => {
    const p = products.find(x => x.id === b.dataset.toggle); if (!p) return;
    try { await updateDoc(doc(db, 'products', p.id), { active: !p.active, updatedAt: serverTimestamp() }); } catch { toast('تعذر التحديث'); }
  });
  $$('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('حذف المنتوج نهائياً؟ (الطلبات القديمة تبقى)')) return;
    try { await deleteDoc(doc(db, 'products', b.dataset.del)); toast('تم الحذف ✅'); } catch { toast('تعذر الحذف'); }
  });
}
function renderPreview() {
  $('#pfPreview').innerHTML = formImages.map((u, i) => `<div class="image-preview"><img src="${esc(thumb(u, 200))}" alt=""><button type="button" class="remove-img" data-i="${i}">×</button></div>`).join('');
  $$('#pfPreview .remove-img').forEach(b => b.onclick = () => { formImages.splice(Number(b.dataset.i), 1); renderPreview(); });
}
function resetProductForm() {
  $('#productForm').reset(); $('#pfId').value = ''; formImages = []; renderPreview();
  $('#productFormTitle').textContent = '➕ منتوج جديد'; $('#pfCancel').hidden = true; $('#pfActive').checked = true;
}
$('#pfCancel').onclick = resetProductForm;
function editProduct(id) {
  const p = products.find(x => x.id === id); if (!p) return;
  $('#pfId').value = id; $('#pfName').value = p.name || ''; $('#pfPrice').value = p.price ?? '';
  $('#pfOld').value = p.oldPrice || ''; $('#pfCategory').value = p.category || '';
  $('#pfSizes').value = (p.sizes || []).join(', '); $('#pfColors').value = (p.colors || []).join(', ');
  $('#pfStock').value = p.stock == null ? '' : p.stock; $('#pfDesc').value = p.description || '';
  $('#pfActive').checked = !!p.active; formImages = [...(p.images || [])]; renderPreview();
  $('#productFormTitle').textContent = '✏️ تعديل المنتوج'; $('#pfCancel').hidden = false;
  $('#productForm').scrollIntoView({ behavior: 'smooth' });
}
async function uploadImage(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('استعمل JPG أو PNG أو WebP.');
  if (file.size > 8 * 1024 * 1024) throw new Error('الصورة كبيرة (الحد 8MB).');
  const fd = new FormData(); fd.append('file', file); fd.append('upload_preset', PRESET); fd.append('folder', 'store/products');
  const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: 'POST', body: fd });
  const d = await r.json(); if (!r.ok || !d.secure_url) throw new Error(d.error?.message || 'فشل رفع الصورة.');
  return d.secure_url;
}
$('#pfFiles').addEventListener('change', async e => {
  const files = [...e.target.files].slice(0, 6 - formImages.length); if (!files.length) return;
  showLoading(true);
  try { for (const f of files) formImages.push(await uploadImage(f)); renderPreview(); toast('تم رفع الصور ✅'); }
  catch (err) { toast(err.message || 'فشل الرفع'); }
  finally { showLoading(false); e.target.value = ''; }
});
const parseList = v => [...new Set(String(v).split(/[,،\n]/).map(x => x.trim().slice(0, 30)).filter(Boolean))].slice(0, 12);
$('#productForm').addEventListener('submit', async e => {
  e.preventDefault();
  const stockRaw = $('#pfStock').value.trim();
  const data = {
    name: $('#pfName').value.trim(), price: Number($('#pfPrice').value), oldPrice: Number($('#pfOld').value) || 0,
    category: $('#pfCategory').value.trim(), stock: stockRaw === '' ? null : Math.max(0, Math.floor(Number(stockRaw))),
    sizes: parseList($('#pfSizes').value), colors: parseList($('#pfColors').value),
    description: $('#pfDesc').value.trim(), images: formImages.slice(0, 6), active: $('#pfActive').checked, updatedAt: serverTimestamp()
  };
  if (!data.name || !(data.price >= 0)) { toast('اكتب الاسم والسعر'); return; }
  showLoading(true);
  try {
    const id = $('#pfId').value;
    if (id) await updateDoc(doc(db, 'products', id), data);
    else await addDoc(collection(db, 'products'), { ...data, createdAt: serverTimestamp() });
    toast('تم حفظ المنتوج ✅'); resetProductForm();
  } catch (err) { console.error(err); toast('تعذر الحفظ: ' + (err.code || err.message)); }
  finally { showLoading(false); }
});

// ---------- الإعدادات ----------
function showLogo(u) {
  $('#stLogo').value = u || '';
  const t = thumb(u, 160);
  $('#stLogoPreview').innerHTML = t ? `<img src="${esc(t)}" alt="">` : '🛍️';
  $('#stLogoRemove').hidden = !t;
}
$('#stLogoFile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  showLoading(true);
  try { showLogo(await uploadImage(f)); toast('تم رفع الشعار، اضغط حفظ الإعدادات ✅'); }
  catch (err) { toast(err.message || 'فشل الرفع'); }
  finally { showLoading(false); e.target.value = ''; }
});
$('#stLogoRemove').onclick = () => showLogo('');
const SET_FIELDS = { storeName: '#stName', tagline: '#stTagline', phone: '#stPhone', whatsapp: '#stWhatsapp', messenger: '#stMessenger', logo: '#stLogo', metaPixel: '#stMetaPixel', tiktokPixel: '#stTiktokPixel', tiktok: '#stTiktok', facebook: '#stFacebook', instagram: '#stInstagram', heroTitle: '#stHeroTitle', heroText: '#stHeroText', footer: '#stFooter' };
async function loadSettings() {
  try {
    const s = await getDoc(doc(db, 'settings', 'store')); const d = s.exists() ? s.data() : {};
    for (const [k, sel] of Object.entries(SET_FIELDS)) $(sel).value = d[k] || '';
    showLogo(d.logo || '');
    $('#stFee').value = d.deliveryFee ?? ''; $('#stFeeOffice').value = d.deliveryFeeOffice ?? ''; $('#stFree').value = d.freeFrom ?? '';
  } catch (e) { console.warn(e); }
}
$('#settingsForm').addEventListener('submit', async e => {
  e.preventDefault();
  const fee = Math.max(0, Number($('#stFee').value) || 0), feeO = $('#stFeeOffice').value.trim();
  const d = { deliveryFee: fee, deliveryFeeOffice: feeO === '' ? fee : Math.max(0, Number(feeO) || 0), freeFrom: Math.max(0, Number($('#stFree').value) || 0), updatedAt: serverTimestamp() };
  for (const [k, sel] of Object.entries(SET_FIELDS)) d[k] = $(sel).value.trim();
  if (d.metaPixel && !/^\d{8,20}$/.test(d.metaPixel)) { toast('معرّف Meta Pixel لازم أرقام فقط (8-20)'); return; }
  if (d.tiktokPixel && !/^[A-Za-z0-9]{10,30}$/.test(d.tiktokPixel)) { toast('معرّف TikTok Pixel غير صحيح'); return; }
  showLoading(true);
  try { await setDoc(doc(db, 'settings', 'store'), d, { merge: true }); toast('تم حفظ الإعدادات ✅'); }
  catch { toast('تعذر الحفظ'); }
  finally { showLoading(false); }
});

show('gate');

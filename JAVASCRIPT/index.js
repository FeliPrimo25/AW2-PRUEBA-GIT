'use strict';

// ── Storage ──────────────────────────────────────────────────────────────────
const DB_KEY = 'reciboapp_recibos';

function getRecibos() {
  try { return JSON.parse(localStorage.getItem(DB_KEY)) || []; }
  catch { return []; }
}
function saveRecibos(list) {
  localStorage.setItem(DB_KEY, JSON.stringify(list));
}

function nextNumero() {
  const list = getRecibos();
  if (!list.length) return 'REC-0001';
  const nums = list.map(r => parseInt(r.numero.split('-')[1]) || 0);
  return 'REC-' + String(Math.max(...nums) + 1).padStart(4, '0');
}

// ── Navigation ────────────────────────────────────────────────────────────────
let currentScreen = 'screenHome';
let detailId = null;

function showScreen(id, title) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  currentScreen = id;

  const btnBack = document.getElementById('btnBack');
  const headerTitle = document.getElementById('headerTitle');
  const isDetail = id === 'screenDetalle';
  const isMain = ['screenHome', 'screenEmitir', 'screenConsultar'].includes(id);

  btnBack.classList.toggle('hidden', !isDetail);
  headerTitle.textContent = title || 'ReciboApp';

  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.screen === id);
  });

  if (id === 'screenHome') renderHome();
  if (id === 'screenConsultar') renderConsulta();
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => showScreen(btn.dataset.screen));
});

document.getElementById('btnBack').addEventListener('click', () => {
  showScreen('screenConsultar', 'Mis Recibos');
});

// ── Toast ─────────────────────────────────────────────────────────────────────
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}

// ── Format ────────────────────────────────────────────────────────────────────
function fmt(n) {
  return '$' + Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function fmtDate(str) {
  if (!str) return '-';
  const [y, m, d] = str.split('-');
  return `${d}/${m}/${y}`;
}

// ── Items ─────────────────────────────────────────────────────────────────────
let items = [{ desc: '', qty: 1, price: 0 }];

function renderItems() {
  const container = document.getElementById('itemsContainer');
  container.innerHTML = '';
  items.forEach((item, i) => {
    const div = document.createElement('div');
    div.className = 'item-row';
    div.innerHTML = `
      <button type="button" class="btn-remove-item" data-i="${i}" aria-label="Quitar">×</button>
      <div class="item-row-top">
        <input type="text" placeholder="Descripción del ítem" value="${escHtml(item.desc)}" data-field="desc" data-i="${i}">
      </div>
      <div class="item-row-bottom">
        <div>
          <label>Cantidad</label>
          <input type="number" min="1" value="${item.qty}" data-field="qty" data-i="${i}">
        </div>
        <div>
          <label>Precio unit.</label>
          <input type="number" min="0" step="0.01" value="${item.price}" data-field="price" data-i="${i}">
        </div>
        <div class="item-subtotal">${fmt(item.qty * item.price)}</div>
      </div>
    `;
    container.appendChild(div);
  });
  recalcTotals();
}

function recalcTotals() {
  const subtotal = items.reduce((s, it) => s + (it.qty * it.price), 0);
  const iva = document.getElementById('aplicarIva').checked ? subtotal * 0.21 : 0;
  const total = subtotal + iva;
  document.getElementById('subtotalVal').textContent = fmt(subtotal);
  document.getElementById('ivaVal').textContent = fmt(iva);
  document.getElementById('totalFinalVal').textContent = fmt(total);
}

document.getElementById('itemsContainer').addEventListener('input', e => {
  const i = parseInt(e.target.dataset.i);
  const field = e.target.dataset.field;
  if (isNaN(i) || !field) return;
  if (field === 'desc') items[i].desc = e.target.value;
  if (field === 'qty')  items[i].qty  = Math.max(1, parseFloat(e.target.value) || 1);
  if (field === 'price') items[i].price = Math.max(0, parseFloat(e.target.value) || 0);
  recalcTotals();
  const row = e.target.closest('.item-row');
  if (row) {
    const sub = row.querySelector('.item-subtotal');
    if (sub) sub.textContent = fmt(items[i].qty * items[i].price);
  }
});

document.getElementById('itemsContainer').addEventListener('click', e => {
  const btn = e.target.closest('.btn-remove-item');
  if (!btn) return;
  const i = parseInt(btn.dataset.i);
  if (items.length > 1) {
    items.splice(i, 1);
    renderItems();
  }
});

document.getElementById('btnAddItem').addEventListener('click', () => {
  items.push({ desc: '', qty: 1, price: 0 });
  renderItems();
});

document.getElementById('aplicarIva').addEventListener('change', recalcTotals);

// ── Emit Form ─────────────────────────────────────────────────────────────────
const formEmitir = document.getElementById('formEmitir');

// Set today's date as default
document.getElementById('fechaEmision').value = new Date().toISOString().split('T')[0];

// Init one empty item
renderItems();

formEmitir.addEventListener('submit', e => {
  e.preventDefault();

  const nombre = document.getElementById('nombreCliente').value.trim();
  const fecha  = document.getElementById('fechaEmision').value;

  if (!nombre) {
    document.getElementById('nombreCliente').classList.add('error');
    showToast('El nombre del receptor es requerido');
    return;
  }
  if (!fecha) {
    document.getElementById('fechaEmision').classList.add('error');
    showToast('La fecha de emisión es requerida');
    return;
  }

  const subtotal = items.reduce((s, it) => s + (it.qty * it.price), 0);
  const ivaActivo = document.getElementById('aplicarIva').checked;
  const iva = ivaActivo ? subtotal * 0.21 : 0;
  const total = subtotal + iva;
  const estado = document.querySelector('input[name="estadoRecibo"]:checked').value;

  const recibo = {
    id: Date.now().toString(),
    numero: nextNumero(),
    nombre,
    dni:         document.getElementById('dniCliente').value.trim(),
    email:       document.getElementById('emailCliente').value.trim(),
    fechaEmision: fecha,
    fechaVencimiento: document.getElementById('fechaVencimiento').value,
    concepto:    document.getElementById('concepto').value.trim(),
    items:       items.filter(it => it.desc || it.price > 0),
    subtotal,
    iva,
    total,
    ivaActivo,
    estado,
    notas: document.getElementById('notasRecibo').value.trim(),
    createdAt: new Date().toISOString(),
  };

  const list = getRecibos();
  list.unshift(recibo);
  saveRecibos(list);

  showToast(`Recibo ${recibo.numero} emitido`);
  resetForm();
  showScreen('screenConsultar', 'Mis Recibos');
});

function resetForm() {
  formEmitir.reset();
  document.getElementById('fechaEmision').value = new Date().toISOString().split('T')[0];
  document.querySelectorAll('.form-group input.error').forEach(el => el.classList.remove('error'));
  document.querySelector('input[name="estadoRecibo"][value="pendiente"]').checked = true;
  document.getElementById('aplicarIva').checked = true;
  items = [{ desc: '', qty: 1, price: 0 }];
  renderItems();
}

// ── Home ──────────────────────────────────────────────────────────────────────
function renderHome() {
  const list = getRecibos();
  document.getElementById('statTotal').textContent = list.length;
  document.getElementById('statPagado').textContent  = list.filter(r => r.estado === 'pagado').length;
  document.getElementById('statPendiente').textContent = list.filter(r => r.estado === 'pendiente').length;
  document.getElementById('statAnulado').textContent  = list.filter(r => r.estado === 'anulado').length;

  const container = document.getElementById('homeReciboList');
  const recent = list.slice(0, 5);
  if (!recent.length) {
    container.innerHTML = `<div class="empty-state">
      <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 8h10M7 12h10M7 16h6"/></svg>
      <p>Aún no hay recibos.<br>¡Emite el primero!</p>
    </div>`;
    return;
  }
  container.innerHTML = recent.map(r => reciboCardHTML(r)).join('');
  container.querySelectorAll('.recibo-card').forEach(card => {
    card.addEventListener('click', () => openDetail(card.dataset.id));
  });
}

// ── Consulta ──────────────────────────────────────────────────────────────────
let activeFilter = 'todos';
let searchTerm = '';

function renderConsulta() {
  let list = getRecibos();
  if (activeFilter !== 'todos') list = list.filter(r => r.estado === activeFilter);
  if (searchTerm) {
    const t = searchTerm.toLowerCase();
    list = list.filter(r =>
      r.nombre.toLowerCase().includes(t) ||
      r.numero.toLowerCase().includes(t) ||
      (r.concepto || '').toLowerCase().includes(t)
    );
  }

  const container = document.getElementById('consultaReciboList');
  if (!list.length) {
    container.innerHTML = `<div class="empty-state">
      <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
      <p>No hay recibos que<br>coincidan con tu búsqueda.</p>
    </div>`;
    return;
  }
  container.innerHTML = list.map(r => reciboCardHTML(r)).join('');
  container.querySelectorAll('.recibo-card').forEach(card => {
    card.addEventListener('click', () => openDetail(card.dataset.id));
  });
}

document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeFilter = btn.dataset.filter;
    renderConsulta();
  });
});

document.getElementById('searchInput').addEventListener('input', e => {
  searchTerm = e.target.value.trim();
  renderConsulta();
});

// ── Card HTML ─────────────────────────────────────────────────────────────────
function reciboCardHTML(r) {
  return `
    <div class="recibo-card" data-id="${r.id}">
      <div class="recibo-icon">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 8h10M7 12h10M7 16h6"/></svg>
      </div>
      <div class="recibo-info">
        <div class="recibo-num">${r.numero}</div>
        <div class="recibo-nombre">${escHtml(r.nombre)}</div>
        <div class="recibo-fecha">${fmtDate(r.fechaEmision)}${r.concepto ? ' · ' + escHtml(r.concepto) : ''}</div>
      </div>
      <div class="recibo-right">
        <span class="recibo-monto">${fmt(r.total)}</span>
        <span class="badge badge-${r.estado}">${estadoLabel(r.estado)}</span>
      </div>
    </div>
  `;
}

function estadoLabel(e) {
  return { pendiente: 'Pendiente', pagado: 'Pagado', anulado: 'Anulado' }[e] || e;
}

// ── Detail ────────────────────────────────────────────────────────────────────
function openDetail(id) {
  detailId = id;
  const r = getRecibos().find(x => x.id === id);
  if (!r) return;
  renderDetail(r);
  showScreen('screenDetalle', r.numero);
}

function renderDetail(r) {
  const itemsHtml = (r.items && r.items.length)
    ? r.items.map(it => `
      <div class="detail-item-row">
        <span class="detail-item-name">${escHtml(it.desc || 'Sin descripción')}</span>
        <span class="detail-item-qty">x${it.qty}</span>
        <span class="detail-item-price">${fmt(it.qty * it.price)}</span>
      </div>`).join('')
    : '<div class="detail-item-row"><span class="detail-item-name" style="color:var(--gray-400)">Sin ítems</span></div>';

  document.getElementById('reciboDetail').innerHTML = `
    <div class="detail-header">
      <div class="detail-header-num">${r.numero}</div>
      <div class="detail-header-nombre">${escHtml(r.nombre)}</div>
      <div class="detail-header-badge">
        <span class="badge badge-${r.estado}">${estadoLabel(r.estado)}</span>
      </div>
    </div>
    <div class="detail-body">
      ${r.dni ? detailRow('DNI / RUC', escHtml(r.dni)) : ''}
      ${r.email ? detailRow('Email', escHtml(r.email)) : ''}
      ${detailRow('Fecha Emisión', fmtDate(r.fechaEmision))}
      ${r.fechaVencimiento ? detailRow('Vencimiento', fmtDate(r.fechaVencimiento)) : ''}
      ${r.concepto ? detailRow('Concepto', escHtml(r.concepto)) : ''}
    </div>
    <div class="detail-items">
      <div class="detail-items-title">Ítems</div>
      ${itemsHtml}
    </div>
    <div class="detail-totals">
      <div class="detail-total-row"><span>Subtotal</span><span>${fmt(r.subtotal)}</span></div>
      ${r.ivaActivo ? `<div class="detail-total-row"><span>IVA (21%)</span><span>${fmt(r.iva)}</span></div>` : ''}
      <div class="detail-total-row detail-total-final"><span>TOTAL</span><span>${fmt(r.total)}</span></div>
    </div>
    ${r.notas ? `<div class="detail-notas">${escHtml(r.notas)}</div>` : ''}
  `;
}

function detailRow(label, value) {
  return `<div class="detail-row"><span class="detail-row-label">${label}</span><span class="detail-row-value">${value}</span></div>`;
}

// ── Print ─────────────────────────────────────────────────────────────────────
document.getElementById('btnPrint').addEventListener('click', () => {
  window.print();
});

// ── Delete ────────────────────────────────────────────────────────────────────
document.getElementById('btnDelete').addEventListener('click', () => {
  if (!confirm('¿Eliminar este recibo? Esta acción no se puede deshacer.')) return;
  let list = getRecibos().filter(r => r.id !== detailId);
  saveRecibos(list);
  showToast('Recibo eliminado');
  showScreen('screenConsultar', 'Mis Recibos');
});

// ── Change Estado Modal ───────────────────────────────────────────────────────
const modalEstado = document.getElementById('modalEstado');

document.getElementById('btnChangeEstado').addEventListener('click', () => {
  const r = getRecibos().find(x => x.id === detailId);
  if (!r) return;
  document.querySelector(`input[name="estadoModal"][value="${r.estado}"]`).checked = true;
  modalEstado.classList.remove('hidden');
});

document.getElementById('btnModalCancel').addEventListener('click', () => {
  modalEstado.classList.add('hidden');
});

document.getElementById('btnModalConfirm').addEventListener('click', () => {
  const nuevoEstado = document.querySelector('input[name="estadoModal"]:checked').value;
  let list = getRecibos();
  const idx = list.findIndex(r => r.id === detailId);
  if (idx !== -1) {
    list[idx].estado = nuevoEstado;
    saveRecibos(list);
    renderDetail(list[idx]);
    document.getElementById('headerTitle').textContent = list[idx].numero;
    showToast(`Estado cambiado a ${estadoLabel(nuevoEstado)}`);
  }
  modalEstado.classList.add('hidden');
  renderConsulta();
});

modalEstado.addEventListener('click', e => {
  if (e.target === modalEstado) modalEstado.classList.add('hidden');
});

// ── Utils ─────────────────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ── Init ──────────────────────────────────────────────────────────────────────
renderHome();

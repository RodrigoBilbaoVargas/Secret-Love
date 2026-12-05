/**
 * ==========================================================================
 * SECRET LOVE — Panel Administrativo (Firebase Auth + Cloud Firestore + Canvas)
 * ==========================================================================
 */

import {
  db,
  auth,
  COLLECTIONS,
  STORE_DEFAULTS,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword
} from './firebase-config.js';

const MAX_PHOTOS = 3;
const PHOTO_MAX_WIDTH = 800;
const PHOTO_QUALITY = 0.78;
const MAX_PHOTOS_BYTES = 850000;

const state = {
  user: null,
  activeTab: 'dashboard',
  categories: [],
  products: [],
  config: { ...STORE_DEFAULTS },
  modalPhotos: [],
  modalSizes: [],
  toastTimer: null
};

const els = {
  authLoading: document.getElementById('auth-loading'),
  authScreen: document.getElementById('auth-screen'),
  loginForm: document.getElementById('login-form'),
  loginEmail: document.getElementById('login-email'),
  loginPassword: document.getElementById('login-password'),
  loginError: document.getElementById('login-error'),
  loginSubmit: document.getElementById('login-submit'),

  adminShell: document.getElementById('admin-shell'),
  adminUserEmail: document.getElementById('admin-user-email'),
  logoutBtn: document.getElementById('logout-btn'),
  tabButtons: document.querySelectorAll('.admin-tab'),
  tabSections: {
    dashboard: document.getElementById('tab-dashboard'),
    productos: document.getElementById('tab-productos'),
    categorias: document.getElementById('tab-categorias'),
    inventario: document.getElementById('tab-inventario'),
    configuracion: document.getElementById('tab-configuracion')
  },

  metricActiveProducts: document.getElementById('metric-active-products'),
  metricActiveCategories: document.getElementById('metric-active-categories'),
  metricSoldoutProducts: document.getElementById('metric-soldout-products'),
  metricLowStock: document.getElementById('metric-low-stock'),
  lowStockList: document.getElementById('low-stock-list'),
  quickNewProductBtn: document.getElementById('quick-new-product-btn'),

  newProductBtn: document.getElementById('new-product-btn'),
  prodSearch: document.getElementById('prod-search'),
  prodFilterCategory: document.getElementById('prod-filter-category'),
  prodFilterStatus: document.getElementById('prod-filter-status'),
  productsList: document.getElementById('products-list'),

  newCategoryBtn: document.getElementById('new-category-btn'),
  categoriesList: document.getElementById('categories-list'),

  invSearch: document.getElementById('inv-search'),
  inventoryList: document.getElementById('inventory-list'),

  settingsForm: document.getElementById('settings-form'),
  cfgWhatsapp: document.getElementById('cfg-whatsapp'),
  cfgEslogan: document.getElementById('cfg-eslogan'),
  cfgFrase: document.getElementById('cfg-frase'),
  cfgDiscrecion: document.getElementById('cfg-discrecion'),
  settingsFeedback: document.getElementById('settings-feedback'),
  saveSettingsBtn: document.getElementById('save-settings-btn'),

  passwordForm: document.getElementById('password-form'),
  pwdCurrent: document.getElementById('pwd-current'),
  pwdNew: document.getElementById('pwd-new'),
  pwdConfirm: document.getElementById('pwd-confirm'),
  passwordFeedback: document.getElementById('password-feedback'),
  savePasswordBtn: document.getElementById('save-password-btn'),

  categoryModal: document.getElementById('category-modal'),
  catModalTitle: document.getElementById('cat-modal-title'),
  catModalClose: document.getElementById('cat-modal-close'),
  catCancelBtn: document.getElementById('cat-cancel-btn'),
  categoryForm: document.getElementById('category-form'),
  catId: document.getElementById('cat-id'),
  catNombre: document.getElementById('cat-nombre'),
  catOrden: document.getElementById('cat-orden'),
  catActiva: document.getElementById('cat-activa'),
  catFormError: document.getElementById('cat-form-error'),
  catSaveBtn: document.getElementById('cat-save-btn'),

  productModal: document.getElementById('product-modal'),
  prodModalTitle: document.getElementById('prod-modal-title'),
  prodModalClose: document.getElementById('prod-modal-close'),
  prodCancelBtn: document.getElementById('prod-cancel-btn'),
  productForm: document.getElementById('product-form'),
  prodId: document.getElementById('prod-id'),
  prodNombre: document.getElementById('prod-nombre'),
  prodCategoria: document.getElementById('prod-categoria'),
  prodPrecio: document.getElementById('prod-precio'),
  prodEstado: document.getElementById('prod-estado'),
  prodDescripcion: document.getElementById('prod-descripcion'),
  prodTela: document.getElementById('prod-tela'),
  prodAjuste: document.getElementById('prod-ajuste'),
  prodPiezas: document.getElementById('prod-piezas'),
  prodPhotoInput: document.getElementById('prod-photo-input'),
  photoStatus: document.getElementById('photo-status'),
  prodPhotosGrid: document.getElementById('prod-photos-grid'),
  addSizeRowBtn: document.getElementById('add-size-row-btn'),
  quickSizeChips: document.querySelectorAll('.quick-size-chip'),
  prodSizesRows: document.getElementById('prod-sizes-rows'),
  prodFormError: document.getElementById('prod-form-error'),
  prodSaveBtn: document.getElementById('prod-save-btn'),

  toast: document.getElementById('admin-toast')
};

/* --------------------------------------------------------------------------
   Utilidades
   -------------------------------------------------------------------------- */

function formatBs(value) {
  const num = Number(value) || 0;
  const rounded = Math.round((num + Number.EPSILON) * 100) / 100;
  return Number.isInteger(rounded) ? `Bs. ${rounded}` : `Bs. ${rounded.toFixed(2)}`;
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function calcStockTotal(tallas) {
  if (!Array.isArray(tallas)) return 0;
  return tallas.reduce((sum, t) => sum + Math.max(0, parseInt(t.stock, 10) || 0), 0);
}

function showToast(msg) {
  if (!els.toast) return;
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2800);
}

function showAlert(el, msg, type = 'danger') {
  if (!el) return;
  el.textContent = msg;
  el.className = `form-alert form-alert--${type}`;
  el.hidden = false;
}

function mapAuthError(err) {
  const code = err && err.code ? err.code : '';
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Correo o contraseña incorrectos.';
  }
  if (code === 'auth/invalid-email') {
    return 'Ingresa un correo electrónico válido.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Demasiados intentos fallidos. Espera unos minutos antes de volver a intentar.';
  }
  if (code === 'auth/weak-password') {
    return 'La nueva contraseña debe tener al menos 6 caracteres.';
  }
  return err && err.message ? err.message : 'No se pudo completar la autenticación.';
}

/* --------------------------------------------------------------------------
   Autenticación (signInWithEmailAndPassword + onAuthStateChanged)
   -------------------------------------------------------------------------- */

function initAuthObserver() {
  onAuthStateChanged(auth, async (user) => {
    els.authLoading.hidden = true;
    state.user = user || null;

    if (!user) {
      els.adminShell.hidden = true;
      els.authScreen.hidden = false;
      return;
    }

    els.authScreen.hidden = true;
    els.adminShell.hidden = false;
    if (els.adminUserEmail) {
      els.adminUserEmail.textContent = user.email || '';
    }

    await loadAllData();
  });
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  els.loginError.hidden = true;

  const email = els.loginEmail.value.trim();
  const password = els.loginPassword.value;
  if (!email || !password) {
    showAlert(els.loginError, 'Ingresa tu correo y contraseña.');
    return;
  }

  els.loginSubmit.disabled = true;
  els.loginSubmit.textContent = 'Ingresando...';
  try {
    await signInWithEmailAndPassword(auth, email, password);
    els.loginForm.reset();
  } catch (err) {
    showAlert(els.loginError, mapAuthError(err));
  } finally {
    els.loginSubmit.disabled = false;
    els.loginSubmit.textContent = 'Ingresar al panel';
  }
}

/* --------------------------------------------------------------------------
   Carga de Firestore
   -------------------------------------------------------------------------- */

async function loadAllData() {
  try {
    const [catSnap, prodSnap, cfgSnap] = await Promise.all([
      getDocs(collection(db, COLLECTIONS.CATEGORIAS)),
      getDocs(collection(db, COLLECTIONS.PRODUCTOS)),
      getDoc(doc(db, COLLECTIONS.CONFIGURACION, COLLECTIONS.CONFIG_DOC_ID))
    ]);

    const cats = [];
    const catNameMap = {};
    catSnap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      const cat = {
        id: docSnap.id,
        nombre: String(d.nombre || '').trim(),
        slug: String(d.slug || '').trim(),
        orden: Number.isFinite(Number(d.orden)) ? Number(d.orden) : 1,
        activa: d.activa !== false
      };
      cats.push(cat);
      catNameMap[cat.id] = cat.nombre;
    });
    cats.sort((a, b) => (a.orden !== b.orden ? a.orden - b.orden : a.nombre.localeCompare(b.nombre)));
    state.categories = cats;

    const prods = [];
    prodSnap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      const tallas = Array.isArray(d.tallas)
        ? d.tallas.map((t) => ({
            talla: String((t && t.talla) || '').trim(),
            stock: Math.max(0, parseInt(t && t.stock, 10) || 0)
          })).filter((t) => t.talla)
        : [];

      const fotos = Array.isArray(d.fotos)
        ? d.fotos.map((f) => (typeof f === 'string' ? f : String((f && f.url) || ''))).filter(Boolean).slice(0, MAX_PHOTOS)
        : [];

      prods.push({
        id: docSnap.id,
        categoria_id: String(d.categoria_id || ''),
        categoria_nombre: catNameMap[String(d.categoria_id || '')] || 'Sin categoría',
        nombre: String(d.nombre || '').trim(),
        precio_bs: Number(d.precio_bs) || 0,
        descripcion: String(d.descripcion || '').trim(),
        tipo_tela: String(d.tipo_tela || '').trim(),
        ajuste: String(d.ajuste || '').trim(),
        piezas_incluidas: String(d.piezas_incluidas || '').trim(),
        fotos,
        tallas,
        stock_total: calcStockTotal(tallas),
        estado: String(d.estado || 'activo').toLowerCase() === 'inactivo' ? 'inactivo' : 'activo',
        creado_en: String(d.creado_en || '')
      });
    });
    prods.sort((a, b) => b.creado_en.localeCompare(a.creado_en));
    state.products = prods;

    const cfgData = cfgSnap.exists() ? cfgSnap.data() : {};
    state.config = {
      whatsapp_numero: String(cfgData.whatsapp_numero || ''),
      eslogan_principal: cfgData.eslogan_principal || STORE_DEFAULTS.eslogan_principal,
      frase_secundaria: cfgData.frase_secundaria || STORE_DEFAULTS.frase_secundaria,
      mensaje_discrecion: cfgData.mensaje_discrecion || STORE_DEFAULTS.mensaje_discrecion
    };

    renderAllViews();
  } catch (err) {
    console.error('Error cargando Firestore:', err);
    showToast('Error al cargar datos de Firestore. Revisa las reglas de seguridad.');
  }
}

function renderAllViews() {
  renderDashboard();
  populateCategorySelects();
  renderCategoriesList();
  renderProductsList();
  renderInventoryList();
  populateSettingsForm();
}

/* --------------------------------------------------------------------------
   Navegación por pestañas
   -------------------------------------------------------------------------- */

function switchTab(tabName) {
  state.activeTab = tabName;
  els.tabButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.tab === tabName);
  });
  Object.keys(els.tabSections).forEach((key) => {
    els.tabSections[key].hidden = key !== tabName;
  });
}

/* --------------------------------------------------------------------------
   Dashboard
   -------------------------------------------------------------------------- */

function renderDashboard() {
  const activeProds = state.products.filter((p) => p.estado === 'activo');
  const activeCats = state.categories.filter((c) => c.activa);
  const soldoutProds = activeProds.filter((p) => p.stock_total === 0);

  const lowStockAlerts = [];
  activeProds.forEach((prod) => {
    prod.tallas.forEach((t) => {
      if (t.stock <= 2) {
        lowStockAlerts.push({
          producto_id: prod.id,
          nombre: prod.nombre,
          talla: t.talla,
          stock: t.stock
        });
      }
    });
  });

  els.metricActiveProducts.textContent = String(activeProds.length);
  els.metricActiveCategories.textContent = String(activeCats.length);
  els.metricSoldoutProducts.textContent = String(soldoutProds.length);
  els.metricLowStock.textContent = String(lowStockAlerts.length);

  els.lowStockList.innerHTML = '';
  if (lowStockAlerts.length === 0) {
    const ok = document.createElement('p');
    ok.className = 'field-hint';
    ok.textContent = 'Todo el inventario activo tiene stock saludable (> 2 unidades por talla).';
    els.lowStockList.appendChild(ok);
    return;
  }

  lowStockAlerts.forEach((alert) => {
    const row = document.createElement('div');
    row.className = 'low-stock-row';

    const text = document.createElement('span');
    text.textContent =
      alert.stock === 0
        ? `${alert.nombre} — Talla ${alert.talla}: Agotada (0)`
        : `${alert.nombre} — Talla ${alert.talla}: Quedan ${alert.stock}`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-outline btn-sm';
    btn.textContent = 'Ajustar';
    btn.addEventListener('click', () => {
      els.invSearch.value = alert.nombre;
      switchTab('inventario');
      renderInventoryList();
    });

    row.append(text, btn);
    els.lowStockList.appendChild(row);
  });
}

/* --------------------------------------------------------------------------
   Categorías (CRUD + Bloqueo si tiene productos)
   -------------------------------------------------------------------------- */

function populateCategorySelects() {
  const prevFilter = els.prodFilterCategory.value;
  els.prodFilterCategory.innerHTML = '<option value="ALL">Todas las categorías</option>';
  state.categories.forEach((cat) => {
    const opt = document.createElement('option');
    opt.value = cat.id;
    opt.textContent = cat.activa ? cat.nombre : `${cat.nombre} (Inactiva)`;
    els.prodFilterCategory.appendChild(opt);
  });
  if (prevFilter && state.categories.some((c) => c.id === prevFilter)) {
    els.prodFilterCategory.value = prevFilter;
  }

  els.prodCategoria.innerHTML = '';
  if (state.categories.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Primero crea una categoría';
    els.prodCategoria.appendChild(opt);
    return;
  }

  state.categories.forEach((cat) => {
    const opt = document.createElement('option');
    opt.value = cat.id;
    opt.textContent = cat.activa ? cat.nombre : `${cat.nombre} (Inactiva)`;
    els.prodCategoria.appendChild(opt);
  });
}

function renderCategoriesList() {
  els.categoriesList.innerHTML = '';
  if (state.categories.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    empty.textContent = 'Aún no has creado categorías. Crea la primera para organizar tu colección.';
    els.categoriesList.appendChild(empty);
    return;
  }

  state.categories.forEach((cat) => {
    const prodCount = state.products.filter((p) => p.categoria_id === cat.id).length;

    const card = document.createElement('article');
    card.className = 'admin-item-card admin-item-card--row';

    const info = document.createElement('div');
    const title = document.createElement('h3');
    title.className = 'admin-prod-title';
    title.textContent = cat.nombre;

    const meta = document.createElement('div');
    meta.className = 'admin-prod-meta';

    const status = document.createElement('span');
    status.className = `status-pill ${cat.activa ? 'status-pill--ok' : 'status-pill--muted'}`;
    status.textContent = cat.activa ? 'Activa' : 'Inactiva';

    const orderSpan = document.createElement('span');
    orderSpan.textContent = `Orden: ${cat.orden}`;

    const countSpan = document.createElement('span');
    countSpan.textContent = prodCount === 1 ? '1 producto' : `${prodCount} productos`;

    meta.append(status, orderSpan, countSpan);
    info.append(title, meta);

    const actions = document.createElement('div');
    actions.className = 'admin-item-actions';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'btn btn-outline btn-sm';
    toggleBtn.textContent = cat.activa ? 'Desactivar' : 'Activar';
    toggleBtn.addEventListener('click', () => toggleCategoryActive(cat));

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-outline btn-sm';
    editBtn.textContent = 'Editar';
    editBtn.addEventListener('click', () => openCategoryModal(cat));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger-outline btn-sm';
    delBtn.textContent = 'Eliminar';
    delBtn.addEventListener('click', () => handleDeleteCategory(cat, prodCount));

    actions.append(toggleBtn, editBtn, delBtn);
    card.append(info, actions);
    els.categoriesList.appendChild(card);
  });
}

function openCategoryModal(cat = null) {
  els.catFormError.hidden = true;
  if (cat) {
    els.catModalTitle.textContent = 'Editar categoría';
    els.catId.value = cat.id;
    els.catNombre.value = cat.nombre;
    els.catOrden.value = String(cat.orden);
    els.catActiva.checked = cat.activa;
  } else {
    els.catModalTitle.textContent = 'Nueva categoría';
    els.catId.value = '';
    els.catNombre.value = '';
    els.catOrden.value = String(state.categories.length + 1);
    els.catActiva.checked = true;
  }
  els.categoryModal.hidden = false;
  els.catNombre.focus();
}

function closeCategoryModal() {
  els.categoryModal.hidden = true;
}

async function handleSaveCategory(e) {
  e.preventDefault();
  els.catFormError.hidden = true;

  const id = els.catId.value.trim();
  const nombre = els.catNombre.value.trim();
  const orden = parseInt(els.catOrden.value, 10);
  const activa = els.catActiva.checked;

  if (!nombre) {
    showAlert(els.catFormError, 'El nombre de la categoría es obligatorio.');
    return;
  }

  const slug = slugify(nombre);
  if (!slug) {
    showAlert(els.catFormError, 'El nombre debe incluir letras o números.');
    return;
  }

  const duplicate = state.categories.some((c) => c.id !== id && c.slug === slug);
  if (duplicate) {
    showAlert(els.catFormError, 'Ya existe una categoría con ese nombre.');
    return;
  }

  els.catSaveBtn.disabled = true;
  els.catSaveBtn.textContent = 'Guardando...';

  try {
    const now = new Date().toISOString();
    const payload = {
      nombre,
      slug,
      orden: Number.isNaN(orden) ? 1 : orden,
      activa,
      actualizado_en: now
    };

    if (id) {
      await updateDoc(doc(db, COLLECTIONS.CATEGORIAS, id), payload);
      showToast('Categoría actualizada');
    } else {
      await addDoc(collection(db, COLLECTIONS.CATEGORIAS), {
        ...payload,
        creado_en: now
      });
      showToast('Categoría creada');
    }

    closeCategoryModal();
    await loadAllData();
  } catch (err) {
    console.error(err);
    showAlert(els.catFormError, 'No se pudo guardar la categoría.');
  } finally {
    els.catSaveBtn.disabled = false;
    els.catSaveBtn.textContent = 'Guardar categoría';
  }
}

async function toggleCategoryActive(cat) {
  try {
    await updateDoc(doc(db, COLLECTIONS.CATEGORIAS, cat.id), {
      activa: !cat.activa,
      actualizado_en: new Date().toISOString()
    });
    showToast(cat.activa ? 'Categoría desactivada' : 'Categoría activada');
    await loadAllData();
  } catch (err) {
    console.error(err);
    showToast('No se pudo actualizar la categoría.');
  }
}

async function handleDeleteCategory(cat, prodCount) {
  if (prodCount > 0) {
    showToast(`No puedes eliminar "${cat.nombre}" porque tiene ${prodCount} producto(s) asociado(s).`);
    return;
  }
  if (!window.confirm(`¿Eliminar la categoría "${cat.nombre}"?`)) return;

  try {
    await deleteDoc(doc(db, COLLECTIONS.CATEGORIAS, cat.id));
    showToast('Categoría eliminada');
    await loadAllData();
  } catch (err) {
    console.error(err);
    showToast('No se pudo eliminar la categoría.');
  }
}

/* --------------------------------------------------------------------------
   Productos + Compresión de Imágenes (<canvas> máx. 800px, calidad 0.78)
   -------------------------------------------------------------------------- */

function renderProductsList() {
  const search = els.prodSearch.value.trim().toLowerCase();
  const catFilter = els.prodFilterCategory.value;
  const statusFilter = els.prodFilterStatus.value;

  const filtered = state.products.filter((p) => {
    if (search && !p.nombre.toLowerCase().includes(search)) return false;
    if (catFilter !== 'ALL' && p.categoria_id !== catFilter) return false;
    if (statusFilter === 'activo' && p.estado !== 'activo') return false;
    if (statusFilter === 'inactivo' && p.estado !== 'inactivo') return false;
    if (statusFilter === 'agotado' && p.stock_total > 0) return false;
    return true;
  });

  els.productsList.innerHTML = '';
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    empty.textContent =
      state.products.length === 0
        ? 'Aún no hay productos registrados. Crea el primero.'
        : 'Ningún producto coincide con los filtros actuales.';
    els.productsList.appendChild(empty);
    return;
  }

  filtered.forEach((prod) => {
    const card = document.createElement('article');
    card.className = 'admin-item-card admin-item-card--row';

    const main = document.createElement('div');
    main.className = 'admin-prod-main';

    const thumb = document.createElement('div');
    thumb.className = 'admin-prod-thumb';
    if (prod.fotos.length > 0) {
      const img = document.createElement('img');
      img.src = prod.fotos[0];
      img.alt = prod.nombre;
      thumb.appendChild(img);
    } else {
      thumb.textContent = 'Sin foto';
    }

    const info = document.createElement('div');
    info.className = 'admin-prod-info';

    const title = document.createElement('h3');
    title.className = 'admin-prod-title';
    title.textContent = prod.nombre;

    const meta = document.createElement('div');
    meta.className = 'admin-prod-meta';

    const price = document.createElement('span');
    price.className = 'admin-prod-price';
    price.textContent = formatBs(prod.precio_bs);

    const catSpan = document.createElement('span');
    catSpan.textContent = prod.categoria_nombre;

    const statusBadge = document.createElement('span');
    if (prod.estado === 'inactivo') {
      statusBadge.className = 'status-pill status-pill--muted';
      statusBadge.textContent = 'Inactivo';
    } else if (prod.stock_total === 0) {
      statusBadge.className = 'status-pill status-pill--danger';
      statusBadge.textContent = 'Agotado';
    } else {
      statusBadge.className = 'status-pill status-pill--ok';
      statusBadge.textContent = `Stock: ${prod.stock_total}`;
    }

    const sizesSummary = document.createElement('span');
    sizesSummary.textContent = prod.tallas.map((t) => `${t.talla}:${t.stock}`).join(' · ');

    meta.append(price, catSpan, statusBadge, sizesSummary);
    info.append(title, meta);
    main.append(thumb, info);

    const actions = document.createElement('div');
    actions.className = 'admin-item-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-outline btn-sm';
    editBtn.textContent = 'Editar';
    editBtn.addEventListener('click', () => openProductModal(prod));

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'btn btn-outline btn-sm';
    toggleBtn.textContent = prod.estado === 'activo' ? 'Desactivar' : 'Activar';
    toggleBtn.addEventListener('click', () => toggleProductStatus(prod));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger-outline btn-sm';
    delBtn.textContent = 'Eliminar';
    delBtn.addEventListener('click', () => handleDeleteProduct(prod));

    actions.append(editBtn, toggleBtn, delBtn);
    card.append(main, actions);
    els.productsList.appendChild(card);
  });
}

function openProductModal(prod = null) {
  if (state.categories.length === 0) {
    showToast('Primero crea al menos una categoría.');
    switchTab('categorias');
    openCategoryModal();
    return;
  }

  els.prodFormError.hidden = true;
  els.photoStatus.hidden = true;
  populateCategorySelects();

  if (prod) {
    els.prodModalTitle.textContent = 'Editar producto';
    els.prodId.value = prod.id;
    els.prodNombre.value = prod.nombre;
    els.prodCategoria.value = prod.categoria_id;
    els.prodPrecio.value = String(prod.precio_bs);
    els.prodEstado.value = prod.estado;
    els.prodDescripcion.value = prod.descripcion;
    els.prodTela.value = prod.tipo_tela;
    els.prodAjuste.value = prod.ajuste;
    els.prodPiezas.value = prod.piezas_incluidas;
    state.modalPhotos = [...prod.fotos];
    state.modalSizes = prod.tallas.map((t) => ({ talla: t.talla, stock: t.stock }));
  } else {
    els.prodModalTitle.textContent = 'Nuevo producto';
    els.prodId.value = '';
    els.prodNombre.value = '';
    els.prodCategoria.value = state.categories[0].id;
    els.prodPrecio.value = '';
    els.prodEstado.value = 'activo';
    els.prodDescripcion.value = '';
    els.prodTela.value = '';
    els.prodAjuste.value = '';
    els.prodPiezas.value = '';
    state.modalPhotos = [];
    state.modalSizes = [{ talla: 'S', stock: 1 }, { talla: 'M', stock: 1 }];
  }

  renderModalPhotos();
  renderModalSizeRows();
  els.productModal.hidden = false;
}

function closeProductModal() {
  els.productModal.hidden = true;
}

/**
 * Comprime imagen en cliente mediante <canvas>: máximo 800px de ancho, calidad 0.78
 */
function compressImageToDataUrl(file, maxWidth = PHOTO_MAX_WIDTH, quality = PHOTO_QUALITY) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Archivo de imagen inválido.'));
      img.onload = () => {
        let targetW = img.naturalWidth || img.width;
        let targetH = img.naturalHeight || img.height;

        if (targetW > maxWidth) {
          targetH = Math.round((targetH * maxWidth) / targetW);
          targetW = maxWidth;
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

async function handlePhotoFilesSelected(e) {
  const files = Array.from(e.target.files || []);
  e.target.value = '';
  if (files.length === 0) return;

  const slotsLeft = MAX_PHOTOS - state.modalPhotos.length;
  if (slotsLeft <= 0) {
    showToast(`Máximo ${MAX_PHOTOS} fotografías por producto.`);
    return;
  }

  const toProcess = files.slice(0, slotsLeft);
  if (files.length > slotsLeft) {
    showToast(`Solo se agregaron ${slotsLeft} foto(s) (máximo ${MAX_PHOTOS} por prenda).`);
  }

  els.photoStatus.hidden = false;
  els.photoStatus.textContent = 'Comprimiendo fotografías...';

  try {
    for (const file of toProcess) {
      let compressed = await compressImageToDataUrl(file, PHOTO_MAX_WIDTH, PHOTO_QUALITY);
      // Respaldo adicional si una foto es muy pesada para el límite de 1 MiB de Firestore
      if (compressed.length > 290000) {
        compressed = await compressImageToDataUrl(file, 680, 0.72);
      }
      state.modalPhotos.push(compressed);
    }
    renderModalPhotos();
  } catch (err) {
    console.error(err);
    showToast('No se pudo procesar una de las imágenes.');
  } finally {
    els.photoStatus.hidden = true;
  }
}

function renderModalPhotos() {
  els.prodPhotosGrid.innerHTML = '';
  if (state.modalPhotos.length === 0) {
    const hint = document.createElement('p');
    hint.className = 'field-hint';
    hint.style.gridColumn = '1 / -1';
    hint.textContent = 'Sin fotografías todavía. Sube entre 1 y 3 fotos verticales.';
    els.prodPhotosGrid.appendChild(hint);
    return;
  }

  state.modalPhotos.forEach((src, index) => {
    const card = document.createElement('div');
    card.className = 'photo-admin-card';

    const media = document.createElement('div');
    media.className = 'photo-admin-card__media';
    const img = document.createElement('img');
    img.src = src;
    img.alt = `Foto ${index + 1}`;
    media.appendChild(img);

    if (index === 0) {
      const badge = document.createElement('span');
      badge.className = 'photo-main-badge';
      badge.textContent = 'Principal';
      media.appendChild(badge);
    }

    const actions = document.createElement('div');
    actions.className = 'photo-admin-card__actions';

    const leftBtn = document.createElement('button');
    leftBtn.type = 'button';
    leftBtn.className = 'photo-mini-btn';
    leftBtn.textContent = '←';
    leftBtn.disabled = index === 0;
    leftBtn.title = 'Mover antes';
    leftBtn.addEventListener('click', () => {
      const tmp = state.modalPhotos[index - 1];
      state.modalPhotos[index - 1] = state.modalPhotos[index];
      state.modalPhotos[index] = tmp;
      renderModalPhotos();
    });

    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'photo-mini-btn';
    mainBtn.textContent = '★';
    mainBtn.disabled = index === 0;
    mainBtn.title = 'Elegir como foto principal';
    mainBtn.addEventListener('click', () => {
      const [chosen] = state.modalPhotos.splice(index, 1);
      state.modalPhotos.unshift(chosen);
      renderModalPhotos();
    });

    const rightBtn = document.createElement('button');
    rightBtn.type = 'button';
    rightBtn.className = 'photo-mini-btn';
    rightBtn.textContent = '→';
    rightBtn.disabled = index === state.modalPhotos.length - 1;
    rightBtn.title = 'Mover después';
    rightBtn.addEventListener('click', () => {
      const tmp = state.modalPhotos[index + 1];
      state.modalPhotos[index + 1] = state.modalPhotos[index];
      state.modalPhotos[index] = tmp;
      renderModalPhotos();
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'photo-mini-btn photo-mini-btn--danger';
    delBtn.textContent = '×';
    delBtn.title = 'Quitar foto';
    delBtn.addEventListener('click', () => {
      state.modalPhotos.splice(index, 1);
      renderModalPhotos();
    });

    actions.append(leftBtn, mainBtn, rightBtn, delBtn);
    card.append(media, actions);
    els.prodPhotosGrid.appendChild(card);
  });
}

function renderModalSizeRows() {
  els.prodSizesRows.innerHTML = '';
  state.modalSizes.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'size-edit-row';

    const sizeInput = document.createElement('input');
    sizeInput.type = 'text';
    sizeInput.placeholder = 'Talla (ej. S, 34B, Talla única)';
    sizeInput.value = item.talla;
    sizeInput.addEventListener('input', (e) => {
      state.modalSizes[index].talla = e.target.value;
    });

    const stockInput = document.createElement('input');
    stockInput.type = 'number';
    stockInput.min = '0';
    stockInput.step = '1';
    stockInput.value = String(item.stock);
    stockInput.setAttribute('aria-label', 'Stock');
    stockInput.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      state.modalSizes[index].stock = Number.isNaN(val) || val < 0 ? 0 : val;
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger-outline btn-sm';
    delBtn.textContent = 'Quitar';
    delBtn.disabled = state.modalSizes.length <= 1;
    delBtn.addEventListener('click', () => {
      state.modalSizes.splice(index, 1);
      renderModalSizeRows();
    });

    row.append(sizeInput, stockInput, delBtn);
    els.prodSizesRows.appendChild(row);
  });
}

async function handleSaveProduct(e) {
  e.preventDefault();
  els.prodFormError.hidden = true;

  const id = els.prodId.value.trim();
  const nombre = els.prodNombre.value.trim();
  const categoriaId = els.prodCategoria.value.trim();
  const precioBs = parseFloat(els.prodPrecio.value);
  const estado = els.prodEstado.value === 'inactivo' ? 'inactivo' : 'activo';
  const descripcion = els.prodDescripcion.value.trim();
  const tipoTela = els.prodTela.value.trim();
  const ajuste = els.prodAjuste.value.trim();
  const piezasIncluidas = els.prodPiezas.value.trim();

  if (!nombre) {
    showAlert(els.prodFormError, 'El nombre del producto es obligatorio.');
    return;
  }
  if (!categoriaId) {
    showAlert(els.prodFormError, 'Selecciona una categoría.');
    return;
  }
  if (Number.isNaN(precioBs) || precioBs <= 0) {
    showAlert(els.prodFormError, 'El precio en Bs. debe ser mayor a 0.');
    return;
  }

  const seenSizes = new Set();
  const cleanSizes = [];
  for (const row of state.modalSizes) {
    const talla = String(row.talla || '').trim();
    if (!talla) continue;
    const key = talla.toLowerCase();
    if (seenSizes.has(key)) {
      showAlert(els.prodFormError, `La talla "${talla}" está repetida.`);
      return;
    }
    seenSizes.add(key);
    cleanSizes.push({
      talla,
      stock: Math.max(0, parseInt(row.stock, 10) || 0)
    });
  }

  if (cleanSizes.length === 0) {
    showAlert(els.prodFormError, 'Agrega al menos una talla con su inventario.');
    return;
  }

  const fotos = state.modalPhotos.slice(0, MAX_PHOTOS);
  const totalPhotosSize = JSON.stringify(fotos).length;
  if (totalPhotosSize > MAX_PHOTOS_BYTES) {
    showAlert(
      els.prodFormError,
      'Las imágenes pesan demasiado juntas para Firestore. Quita una o vuelve a subirlas con menor tamaño.'
    );
    return;
  }

  els.prodSaveBtn.disabled = true;
  els.prodSaveBtn.textContent = 'Guardando...';

  try {
    const now = new Date().toISOString();
    const payload = {
      categoria_id: categoriaId,
      nombre,
      precio_bs: Math.round((precioBs + Number.EPSILON) * 100) / 100,
      descripcion,
      tipo_tela: tipoTela,
      ajuste,
      piezas_incluidas: piezasIncluidas,
      fotos,
      tallas: cleanSizes,
      estado,
      actualizado_en: now
    };

    if (id) {
      await updateDoc(doc(db, COLLECTIONS.PRODUCTOS, id), payload);
      showToast('Producto actualizado');
    } else {
      await addDoc(collection(db, COLLECTIONS.PRODUCTOS), {
        ...payload,
        creado_en: now
      });
      showToast('Producto creado');
    }

    closeProductModal();
    await loadAllData();
  } catch (err) {
    console.error(err);
    showAlert(els.prodFormError, 'No se pudo guardar el producto en Firestore.');
  } finally {
    els.prodSaveBtn.disabled = false;
    els.prodSaveBtn.textContent = 'Guardar producto';
  }
}

async function toggleProductStatus(prod) {
  const nextStatus = prod.estado === 'activo' ? 'inactivo' : 'activo';
  try {
    await updateDoc(doc(db, COLLECTIONS.PRODUCTOS, prod.id), {
      estado: nextStatus,
      actualizado_en: new Date().toISOString()
    });
    showToast(nextStatus === 'activo' ? 'Producto activado' : 'Producto desactivado');
    await loadAllData();
  } catch (err) {
    console.error(err);
    showToast('No se pudo cambiar el estado.');
  }
}

async function handleDeleteProduct(prod) {
  if (!window.confirm(`¿Eliminar permanentemente "${prod.nombre}"?`)) return;
  try {
    await deleteDoc(doc(db, COLLECTIONS.PRODUCTOS, prod.id));
    showToast('Producto eliminado');
    await loadAllData();
  } catch (err) {
    console.error(err);
    showToast('No se pudo eliminar el producto.');
  }
}

/* --------------------------------------------------------------------------
   Inventario (Ajuste rápido numérico por talla)
   -------------------------------------------------------------------------- */

function renderInventoryList() {
  const search = els.invSearch.value.trim().toLowerCase();
  const filtered = state.products.filter(
    (p) => !search || p.nombre.toLowerCase().includes(search)
  );

  els.inventoryList.innerHTML = '';
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    empty.textContent = 'No hay productos para mostrar en inventario.';
    els.inventoryList.appendChild(empty);
    return;
  }

  filtered.forEach((prod) => {
    const card = document.createElement('article');
    card.className = 'admin-item-card';

    const header = document.createElement('div');
    header.className = 'admin-prod-meta';
    const title = document.createElement('strong');
    title.style.fontFamily = 'var(--font-display)';
    title.style.fontSize = '1.2rem';
    title.style.color = 'var(--color-charcoal)';
    title.textContent = prod.nombre;

    const catTag = document.createElement('span');
    catTag.textContent = `(${prod.categoria_nombre})`;
    header.append(title, catTag);

    const draftTallas = prod.tallas.map((t) => ({ talla: t.talla, stock: t.stock }));
    const sizesGrid = document.createElement('div');
    sizesGrid.className = 'inv-sizes-grid';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn btn-primary btn-sm';
    saveBtn.textContent = 'Guardar stock';
    saveBtn.disabled = true;

    const markDirty = () => {
      saveBtn.disabled = false;
    };

    draftTallas.forEach((t) => {
      const box = document.createElement('div');
      box.className = 'inv-size-box';

      const name = document.createElement('span');
      name.className = 'inv-size-name';
      name.textContent = t.talla;

      const stepper = document.createElement('div');
      stepper.className = 'inv-stepper';

      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'inv-step-btn';
      minus.textContent = '−';

      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.step = '1';
      input.className = 'inv-stock-input';
      input.value = String(t.stock);
      input.setAttribute('aria-label', `Stock talla ${t.talla}`);

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'inv-step-btn';
      plus.textContent = '+';

      minus.addEventListener('click', () => {
        if (t.stock > 0) {
          t.stock -= 1;
          input.value = String(t.stock);
          markDirty();
        }
      });

      plus.addEventListener('click', () => {
        t.stock += 1;
        input.value = String(t.stock);
        markDirty();
      });

      input.addEventListener('input', () => {
        const val = parseInt(input.value, 10);
        t.stock = Number.isNaN(val) || val < 0 ? 0 : val;
        markDirty();
      });

      stepper.append(minus, input, plus);
      box.append(name, stepper);
      sizesGrid.appendChild(box);
    });

    const footer = document.createElement('div');
    footer.className = 'inv-card-footer';
    const totalLabel = document.createElement('span');
    totalLabel.className = 'field-hint';
    totalLabel.textContent = `Total actual: ${prod.stock_total} unidad(es)`;

    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Guardando...';
      try {
        await updateDoc(doc(db, COLLECTIONS.PRODUCTOS, prod.id), {
          tallas: draftTallas,
          actualizado_en: new Date().toISOString()
        });
        showToast(`Stock de "${prod.nombre}" actualizado`);
        await loadAllData();
      } catch (err) {
        console.error(err);
        showToast('No se pudo actualizar el stock.');
        saveBtn.disabled = false;
        saveBtn.textContent = 'Guardar stock';
      }
    });

    footer.append(totalLabel, saveBtn);
    card.append(header, sizesGrid, footer);
    els.inventoryList.appendChild(card);
  });
}

/* --------------------------------------------------------------------------
   Configuración y Contraseña
   -------------------------------------------------------------------------- */

function populateSettingsForm() {
  els.cfgWhatsapp.value = state.config.whatsapp_numero || '';
  els.cfgEslogan.value = state.config.eslogan_principal || '';
  els.cfgFrase.value = state.config.frase_secundaria || '';
  els.cfgDiscrecion.value = state.config.mensaje_discrecion || '';
}

async function handleSaveSettings(e) {
  e.preventDefault();
  els.settingsFeedback.hidden = true;

  const whatsapp = els.cfgWhatsapp.value.replace(/\D/g, '');
  if (whatsapp && (whatsapp.length < 8 || whatsapp.length > 15)) {
    showAlert(
      els.settingsFeedback,
      'El número de WhatsApp debe tener entre 8 y 15 dígitos (incluyendo código de país).'
    );
    return;
  }

  const payload = {
    whatsapp_numero: whatsapp,
    eslogan_principal: els.cfgEslogan.value.trim() || STORE_DEFAULTS.eslogan_principal,
    frase_secundaria: els.cfgFrase.value.trim() || STORE_DEFAULTS.frase_secundaria,
    mensaje_discrecion: els.cfgDiscrecion.value.trim() || STORE_DEFAULTS.mensaje_discrecion,
    actualizado_en: new Date().toISOString()
  };

  els.saveSettingsBtn.disabled = true;
  els.saveSettingsBtn.textContent = 'Guardando...';
  try {
    await setDoc(doc(db, COLLECTIONS.CONFIGURACION, COLLECTIONS.CONFIG_DOC_ID), payload, {
      merge: true
    });
    state.config = payload;
    showAlert(els.settingsFeedback, 'Configuración guardada correctamente.', 'success');
    showToast('Configuración actualizada');
  } catch (err) {
    console.error(err);
    showAlert(els.settingsFeedback, 'No se pudo guardar la configuración.');
  } finally {
    els.saveSettingsBtn.disabled = false;
    els.saveSettingsBtn.textContent = 'Guardar configuración';
  }
}

async function handlePasswordUpdate(e) {
  e.preventDefault();
  els.passwordFeedback.hidden = true;

  const user = auth.currentUser;
  if (!user || !user.email) return;

  const currentPwd = els.pwdCurrent.value;
  const newPwd = els.pwdNew.value;
  const confirmPwd = els.pwdConfirm.value;

  if (!currentPwd || !newPwd) {
    showAlert(els.passwordFeedback, 'Completa la contraseña actual y la nueva.');
    return;
  }
  if (newPwd.length < 6) {
    showAlert(els.passwordFeedback, 'La nueva contraseña debe tener al menos 6 caracteres.');
    return;
  }
  if (newPwd !== confirmPwd) {
    showAlert(els.passwordFeedback, 'Las contraseñas nuevas no coinciden.');
    return;
  }

  els.savePasswordBtn.disabled = true;
  els.savePasswordBtn.textContent = 'Actualizando...';

  try {
    const cred = EmailAuthProvider.credential(user.email, currentPwd);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPwd);
    els.passwordForm.reset();
    showAlert(els.passwordFeedback, 'Contraseña actualizada correctamente.', 'success');
  } catch (err) {
    console.error(err);
    showAlert(els.passwordFeedback, mapAuthError(err));
  } finally {
    els.savePasswordBtn.disabled = false;
    els.savePasswordBtn.textContent = 'Actualizar contraseña';
  }
}

/* --------------------------------------------------------------------------
   Eventos
   -------------------------------------------------------------------------- */

function bindEvents() {
  els.loginForm?.addEventListener('submit', handleLoginSubmit);
  els.logoutBtn?.addEventListener('click', () => signOut(auth));

  els.tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  els.quickNewProductBtn?.addEventListener('click', () => {
    switchTab('productos');
    openProductModal();
  });

  els.newCategoryBtn?.addEventListener('click', () => openCategoryModal());
  els.catModalClose?.addEventListener('click', closeCategoryModal);
  els.catCancelBtn?.addEventListener('click', closeCategoryModal);
  els.categoryModal?.addEventListener('click', (e) => {
    if (e.target === els.categoryModal) closeCategoryModal();
  });
  els.categoryForm?.addEventListener('submit', handleSaveCategory);

  els.newProductBtn?.addEventListener('click', () => openProductModal());
  els.prodModalClose?.addEventListener('click', closeProductModal);
  els.prodCancelBtn?.addEventListener('click', closeProductModal);
  els.productModal?.addEventListener('click', (e) => {
    if (e.target === els.productModal) closeProductModal();
  });
  els.productForm?.addEventListener('submit', handleSaveProduct);
  els.prodPhotoInput?.addEventListener('change', handlePhotoFilesSelected);

  els.addSizeRowBtn?.addEventListener('click', () => {
    state.modalSizes.push({ talla: '', stock: 0 });
    renderModalSizeRows();
  });

  els.quickSizeChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const sizeName = chip.dataset.size;
      const exists = state.modalSizes.some(
        (s) => s.talla.trim().toLowerCase() === sizeName.toLowerCase()
      );
      if (exists) {
        showToast(`La talla ${sizeName} ya está en la lista.`);
        return;
      }
      // Reemplaza una fila vacía si existe
      const emptyIdx = state.modalSizes.findIndex((s) => !s.talla.trim());
      if (emptyIdx !== -1) {
        state.modalSizes[emptyIdx].talla = sizeName;
        state.modalSizes[emptyIdx].stock = 1;
      } else {
        state.modalSizes.push({ talla: sizeName, stock: 1 });
      }
      renderModalSizeRows();
    });
  });

  els.prodSearch?.addEventListener('input', renderProductsList);
  els.prodFilterCategory?.addEventListener('change', renderProductsList);
  els.prodFilterStatus?.addEventListener('change', renderProductsList);
  els.invSearch?.addEventListener('input', renderInventoryList);

  els.settingsForm?.addEventListener('submit', handleSaveSettings);
  els.passwordForm?.addEventListener('submit', handlePasswordUpdate);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.categoryModal.hidden) closeCategoryModal();
      if (!els.productModal.hidden) closeProductModal();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  initAuthObserver();
});

/**
 * ==========================================================================
 * SECRET LOVE — Tienda Pública (Firestore + Carrito LocalStorage + WhatsApp)
 * ==========================================================================
 */

import {
  db,
  COLLECTIONS,
  STORE_DEFAULTS,
  STORAGE_KEYS,
  collection,
  doc,
  getDoc,
  getDocs
} from './firebase-config.js';

const state = {
  config: { ...STORE_DEFAULTS },
  categories: [], // Solo categorías activas con >= 1 producto activo y stock > 0
  allCategoriesById: {},
  products: [], // Productos activos en categorías activas
  activeCategory: 'ALL',
  cart: [],
  modal: {
    product: null,
    photoIndex: 0,
    selectedSize: null,
    qty: 1
  },
  toastTimer: null
};

const els = {
  heroSlogan: document.getElementById('hero-slogan'),
  heroPhrase: document.getElementById('hero-phrase'),
  heroDiscretionText: document.getElementById('hero-discretion-text'),
  footerSlogan: document.getElementById('footer-slogan'),
  footerDiscretion: document.getElementById('footer-discretion'),
  footerYear: document.getElementById('footer-year'),
  cartDiscretionText: document.getElementById('cart-discretion-text'),

  categoryPills: document.getElementById('category-pills'),
  catalogCounter: document.getElementById('catalog-counter'),
  catalogStatus: document.getElementById('catalog-status'),
  catalogGrid: document.getElementById('catalog-grid'),

  headerCartTrigger: document.getElementById('header-cart-trigger'),
  headerCartCount: document.getElementById('header-cart-count'),
  floatingCartBtn: document.getElementById('floating-cart-btn'),
  floatingCartCount: document.getElementById('floating-cart-count'),

  productModal: document.getElementById('product-modal'),
  productModalClose: document.getElementById('product-modal-close'),
  modalMainImg: document.getElementById('modal-main-img'),
  modalImgPlaceholder: document.getElementById('modal-img-placeholder'),
  galleryPrev: document.getElementById('gallery-prev'),
  galleryNext: document.getElementById('gallery-next'),
  modalThumbs: document.getElementById('modal-thumbs'),
  modalProductCategory: document.getElementById('modal-product-category'),
  modalProductStatus: document.getElementById('modal-product-status'),
  modalProductTitle: document.getElementById('modal-product-title'),
  modalProductPrice: document.getElementById('modal-product-price'),
  modalProductDescription: document.getElementById('modal-product-description'),
  modalProductSpecs: document.getElementById('modal-product-specs'),
  modalSizeHint: document.getElementById('modal-size-hint'),
  modalSizesGrid: document.getElementById('modal-sizes-grid'),
  modalQtySection: document.getElementById('modal-qty-section'),
  modalQtyMinus: document.getElementById('modal-qty-minus'),
  modalQtyVal: document.getElementById('modal-qty-val'),
  modalQtyPlus: document.getElementById('modal-qty-plus'),
  modalQtyNote: document.getElementById('modal-qty-note'),
  modalFeedback: document.getElementById('modal-feedback'),
  modalAddToCart: document.getElementById('modal-add-to-cart'),

  cartDrawer: document.getElementById('cart-drawer'),
  cartDrawerClose: document.getElementById('cart-drawer-close'),
  cartDrawerSubtitle: document.getElementById('cart-drawer-subtitle'),
  cartItemsContainer: document.getElementById('cart-items-container'),
  cartDrawerFooter: document.getElementById('cart-drawer-footer'),
  cartAlert: document.getElementById('cart-alert'),
  cartTotalAmount: document.getElementById('cart-total-amount'),
  checkoutWhatsappBtn: document.getElementById('checkout-whatsapp-btn'),

  toast: document.getElementById('store-toast')
};

/* --------------------------------------------------------------------------
   Utilidades
   -------------------------------------------------------------------------- */

function formatBs(value) {
  const num = Number(value) || 0;
  const rounded = Math.round((num + Number.EPSILON) * 100) / 100;
  return Number.isInteger(rounded) ? `Bs. ${rounded}` : `Bs. ${rounded.toFixed(2)}`;
}

function calcProductStockTotal(tallas) {
  if (!Array.isArray(tallas)) return 0;
  return tallas.reduce((sum, item) => sum + Math.max(0, parseInt(item.stock, 10) || 0), 0);
}

function normalizeSizes(tallas) {
  if (!Array.isArray(tallas)) return [];
  return tallas
    .filter((t) => t && String(t.talla || '').trim() !== '')
    .map((t) => ({
      talla: String(t.talla).trim(),
      stock: Math.max(0, parseInt(t.stock, 10) || 0)
    }));
}

function normalizePhotos(fotos) {
  if (!Array.isArray(fotos)) return [];
  return fotos
    .map((f) => (typeof f === 'string' ? f.trim() : String((f && f.url) || '').trim()))
    .filter(Boolean)
    .slice(0, 3);
}

function showToast(message) {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2600);
}

/* --------------------------------------------------------------------------
   Carga de Firestore y Regla Estricta de Categorías Dinámicas
   -------------------------------------------------------------------------- */

async function loadStorefront() {
  try {
    const [configSnap, catSnap, prodSnap] = await Promise.all([
      getDoc(doc(db, COLLECTIONS.CONFIGURACION, COLLECTIONS.CONFIG_DOC_ID)),
      getDocs(collection(db, COLLECTIONS.CATEGORIAS)),
      getDocs(collection(db, COLLECTIONS.PRODUCTOS))
    ]);

    const configData = configSnap.exists() ? configSnap.data() : {};
    state.config = {
      eslogan_principal: configData.eslogan_principal || STORE_DEFAULTS.eslogan_principal,
      frase_secundaria: configData.frase_secundaria || STORE_DEFAULTS.frase_secundaria,
      mensaje_discrecion: configData.mensaje_discrecion || STORE_DEFAULTS.mensaje_discrecion,
      whatsapp_numero: String(configData.whatsapp_numero || '').replace(/\D/g, '')
    };
    applyBrandConfig();

    const rawCategories = [];
    const catMap = {};
    catSnap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      const cat = {
        id: docSnap.id,
        nombre: String(d.nombre || '').trim(),
        slug: String(d.slug || '').trim(),
        orden: Number.isFinite(Number(d.orden)) ? Number(d.orden) : 1,
        activa: d.activa !== false
      };
      rawCategories.push(cat);
      catMap[cat.id] = cat;
    });
    rawCategories.sort((a, b) => (a.orden !== b.orden ? a.orden - b.orden : a.nombre.localeCompare(b.nombre)));
    state.allCategoriesById = catMap;

    const activeProducts = [];
    const categoriesWithStock = new Set();

    prodSnap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      const estado = String(d.estado || 'activo').toLowerCase();
      if (estado !== 'activo') return;

      const cat = catMap[String(d.categoria_id || '')];
      if (!cat || !cat.activa) return;

      const tallas = normalizeSizes(d.tallas);
      const stockTotal = calcProductStockTotal(tallas);
      if (stockTotal > 0) {
        categoriesWithStock.add(cat.id);
      }

      activeProducts.push({
        id: docSnap.id,
        categoria_id: cat.id,
        categoria_nombre: cat.nombre,
        nombre: String(d.nombre || '').trim(),
        precio_bs: Number(d.precio_bs) || 0,
        descripcion: String(d.descripcion || '').trim(),
        tipo_tela: String(d.tipo_tela || '').trim(),
        ajuste: String(d.ajuste || '').trim(),
        piezas_incluidas: String(d.piezas_incluidas || '').trim(),
        fotos: normalizePhotos(d.fotos),
        tallas,
        stock_total: stockTotal,
        creado_en: String(d.creado_en || '')
      });
    });

    activeProducts.sort((a, b) => b.creado_en.localeCompare(a.creado_en));

    // CRÍTICO: Solo aparecen categorías activas con al menos 1 producto activo con stock > 0
    state.categories = rawCategories.filter((cat) => cat.activa && categoriesWithStock.has(cat.id));
    state.products = activeProducts;

    if (
      state.activeCategory !== 'ALL' &&
      !state.categories.some((c) => c.id === state.activeCategory)
    ) {
      state.activeCategory = 'ALL';
    }

    renderCategories();
    renderCatalog();
    syncCartStockFromProducts();
  } catch (err) {
    console.error('Error cargando catálogo:', err);
    renderCatalogError('No pudimos cargar el catálogo en este momento. Recarga la página en unos segundos.');
  }
}

function applyBrandConfig() {
  if (els.heroSlogan) els.heroSlogan.textContent = state.config.eslogan_principal;
  if (els.heroPhrase) els.heroPhrase.textContent = state.config.frase_secundaria;
  if (els.heroDiscretionText) els.heroDiscretionText.textContent = state.config.mensaje_discrecion;
  if (els.footerSlogan) els.footerSlogan.textContent = state.config.eslogan_principal;
  if (els.footerDiscretion) els.footerDiscretion.textContent = state.config.mensaje_discrecion;
  if (els.cartDiscretionText) els.cartDiscretionText.textContent = state.config.mensaje_discrecion;
}

/* --------------------------------------------------------------------------
   Renderizado de Categorías Dinámicas y Catálogo
   -------------------------------------------------------------------------- */

function renderCategories() {
  if (!els.categoryPills) return;
  els.categoryPills.innerHTML = '';

  const allBtn = createCategoryButton('ALL', 'TODO', state.activeCategory === 'ALL');
  els.categoryPills.appendChild(allBtn);

  state.categories.forEach((cat) => {
    const btn = createCategoryButton(cat.id, cat.nombre, state.activeCategory === cat.id);
    els.categoryPills.appendChild(btn);
  });
}

function createCategoryButton(id, label, isActive) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `cat-pill${isActive ? ' is-active' : ''}`;
  btn.dataset.category = id;
  btn.setAttribute('role', 'tab');
  btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  btn.textContent = label;
  btn.addEventListener('click', () => {
    if (state.activeCategory === id) return;
    state.activeCategory = id;
    renderCategories();
    renderCatalog();
  });
  return btn;
}

function getVisibleProducts() {
  if (state.activeCategory === 'ALL') {
    return state.products;
  }
  return state.products.filter((p) => p.categoria_id === state.activeCategory);
}

function renderCatalogError(message) {
  els.catalogGrid.innerHTML = '';
  els.catalogStatus.hidden = false;
  els.catalogStatus.innerHTML = '';
  const h2 = document.createElement('h2');
  h2.textContent = 'Colección temporalmente no disponible';
  const p = document.createElement('p');
  p.textContent = message;
  els.catalogStatus.append(h2, p);
  els.catalogCounter.textContent = '';
}

function renderCatalog() {
  const visible = getVisibleProducts();
  els.catalogGrid.innerHTML = '';

  if (els.catalogCounter) {
    els.catalogCounter.textContent =
      visible.length === 1 ? '1 prenda' : `${visible.length} prendas`;
  }

  if (visible.length === 0) {
    els.catalogStatus.hidden = false;
    els.catalogStatus.innerHTML = '';
    const h2 = document.createElement('h2');
    h2.textContent = 'Próximamente nuevas piezas';
    const p = document.createElement('p');
    p.textContent = 'Estamos preparando nuestra nueva colección de lencería.';
    els.catalogStatus.append(h2, p);
    return;
  }

  els.catalogStatus.hidden = true;
  const fragment = document.createDocumentFragment();
  visible.forEach((product) => {
    fragment.appendChild(buildProductCard(product));
  });
  els.catalogGrid.appendChild(fragment);
}

function buildProductCard(product) {
  const isSoldOut = product.stock_total <= 0;
  const hasSecondary = product.fotos.length > 1;

  const card = document.createElement('article');
  card.className = `product-card${isSoldOut ? ' is-soldout' : ''}${hasSecondary ? ' has-secondary' : ''}`;
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', `Ver detalle de ${product.nombre}`);

  const media = document.createElement('div');
  media.className = 'product-card__media';

  if (product.fotos.length > 0) {
    const primaryImg = document.createElement('img');
    primaryImg.className = 'product-card__img';
    primaryImg.src = product.fotos[0];
    primaryImg.alt = product.nombre;
    primaryImg.loading = 'lazy';
    primaryImg.decoding = 'async';
    media.appendChild(primaryImg);

    if (hasSecondary) {
      const secondaryImg = document.createElement('img');
      secondaryImg.className = 'product-card__img product-card__img--secondary';
      secondaryImg.src = product.fotos[1];
      secondaryImg.alt = `${product.nombre} — vista alternativa`;
      secondaryImg.loading = 'lazy';
      secondaryImg.decoding = 'async';
      media.appendChild(secondaryImg);
    }
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'product-card__placeholder';
    placeholder.textContent = 'SECRET LOVE';
    media.appendChild(placeholder);
  }

  if (isSoldOut) {
    const badge = document.createElement('span');
    badge.className = 'product-card__badge product-card__badge--soldout';
    badge.textContent = 'Agotado';
    media.appendChild(badge);
  }

  const body = document.createElement('div');
  body.className = 'product-card__body';

  const title = document.createElement('h3');
  title.className = 'product-card__title';
  title.textContent = product.nombre;

  const row = document.createElement('div');
  row.className = 'product-card__row';

  const price = document.createElement('p');
  price.className = 'product-card__price';
  price.textContent = formatBs(product.precio_bs);

  const statusSpan = document.createElement('span');
  statusSpan.className = `product-card__state${isSoldOut ? ' is-soldout' : ''}`;
  statusSpan.textContent = isSoldOut ? 'Agotado' : 'Disponible';

  row.append(price, statusSpan);

  const sizesWrap = document.createElement('div');
  sizesWrap.className = 'product-card__sizes';
  const availableSizes = product.tallas.filter((t) => t.stock > 0);
  if (availableSizes.length > 0) {
    availableSizes.forEach((t) => {
      const chip = document.createElement('span');
      chip.className = 'size-chip';
      chip.textContent = t.talla;
      sizesWrap.appendChild(chip);
    });
  } else {
    const chip = document.createElement('span');
    chip.className = 'size-chip size-chip--muted';
    chip.textContent = 'Sin stock disponible';
    sizesWrap.appendChild(chip);
  }

  body.append(title, row, sizesWrap);
  card.append(media, body);

  const openDetail = () => openProductModal(product.id);
  card.addEventListener('click', openDetail);
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openDetail();
    }
  });

  return card;
}

/* --------------------------------------------------------------------------
   Modal de Detalle del Producto
   -------------------------------------------------------------------------- */

function openProductModal(productId) {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return;

  const firstAvailable = product.tallas.find((t) => t.stock > 0);
  state.modal.product = product;
  state.modal.photoIndex = 0;
  state.modal.selectedSize = firstAvailable ? firstAvailable.talla : null;
  state.modal.qty = 1;

  els.modalProductCategory.textContent = product.categoria_nombre || '';
  els.modalProductTitle.textContent = product.nombre;
  els.modalProductPrice.textContent = formatBs(product.precio_bs);
  els.modalProductDescription.textContent = product.descripcion || '';
  els.modalProductDescription.hidden = !product.descripcion;

  const isSoldOut = product.stock_total <= 0;
  els.modalProductStatus.textContent = isSoldOut ? 'Agotado' : 'Disponible';
  els.modalProductStatus.className = `product-detail__stock-pill${isSoldOut ? ' is-soldout' : ''}`;

  renderModalSpecs(product);
  renderModalGallery();
  renderModalSizesAndQty();

  els.modalFeedback.hidden = true;
  els.productModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeProductModal() {
  els.productModal.hidden = true;
  state.modal.product = null;
  if (els.cartDrawer.hidden) {
    document.body.style.overflow = '';
  }
}

function renderModalSpecs(product) {
  els.modalProductSpecs.innerHTML = '';
  const specs = [
    { label: 'Tela', value: product.tipo_tela },
    { label: 'Ajuste', value: product.ajuste },
    { label: 'Incluye', value: product.piezas_incluidas }
  ].filter((s) => s.value);

  specs.forEach((spec) => {
    const row = document.createElement('div');
    row.className = 'product-spec-item';
    const dt = document.createElement('dt');
    dt.textContent = spec.label;
    const dd = document.createElement('dd');
    dd.textContent = spec.value;
    row.append(dt, dd);
    els.modalProductSpecs.appendChild(row);
  });
}

function renderModalGallery() {
  const product = state.modal.product;
  if (!product) return;
  const fotos = product.fotos;

  if (fotos.length === 0) {
    els.modalMainImg.hidden = true;
    els.modalImgPlaceholder.hidden = false;
    els.galleryPrev.hidden = true;
    els.galleryNext.hidden = true;
    els.modalThumbs.hidden = true;
    return;
  }

  if (state.modal.photoIndex >= fotos.length) state.modal.photoIndex = 0;
  if (state.modal.photoIndex < 0) state.modal.photoIndex = fotos.length - 1;

  els.modalImgPlaceholder.hidden = true;
  els.modalMainImg.hidden = false;
  els.modalMainImg.src = fotos[state.modal.photoIndex];
  els.modalMainImg.alt = `${product.nombre} — foto ${state.modal.photoIndex + 1}`;

  const showNav = fotos.length > 1;
  els.galleryPrev.hidden = !showNav;
  els.galleryNext.hidden = !showNav;
  els.modalThumbs.hidden = !showNav;

  els.modalThumbs.innerHTML = '';
  if (showNav) {
    fotos.forEach((src, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `gallery-thumb-btn${idx === state.modal.photoIndex ? ' is-active' : ''}`;
      btn.setAttribute('aria-label', `Ver foto ${idx + 1}`);
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      btn.appendChild(img);
      btn.addEventListener('click', () => {
        state.modal.photoIndex = idx;
        renderModalGallery();
      });
      els.modalThumbs.appendChild(btn);
    });
  }
}

function getCartQtyFor(productId, talla) {
  const item = state.cart.find(
    (entry) => entry.producto_id === productId && entry.talla.toLowerCase() === talla.toLowerCase()
  );
  return item ? item.cantidad : 0;
}

function renderModalSizesAndQty() {
  const product = state.modal.product;
  if (!product) return;

  els.modalSizesGrid.innerHTML = '';
  const isProductSoldOut = product.stock_total <= 0;

  product.tallas.forEach((t) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const soldOut = t.stock <= 0;
    const isSelected = !soldOut && state.modal.selectedSize === t.talla;
    btn.className = `size-btn${soldOut ? ' is-soldout' : ''}${isSelected ? ' is-selected' : ''}`;
    btn.disabled = soldOut;

    const labelSpan = document.createElement('span');
    labelSpan.textContent = t.talla;
    btn.appendChild(labelSpan);

    if (soldOut) {
      const sub = document.createElement('span');
      sub.className = 'size-btn__sub';
      sub.textContent = 'Agotada';
      btn.appendChild(sub);
    }

    if (!soldOut) {
      btn.addEventListener('click', () => {
        state.modal.selectedSize = t.talla;
        state.modal.qty = 1;
        els.modalFeedback.hidden = true;
        renderModalSizesAndQty();
      });
    }

    els.modalSizesGrid.appendChild(btn);
  });

  if (isProductSoldOut || !state.modal.selectedSize) {
    els.modalSizeHint.textContent = isProductSoldOut ? 'Prenda agotada' : 'Selecciona una talla';
    els.modalQtySection.hidden = true;
    els.modalAddToCart.disabled = true;
    els.modalAddToCart.textContent = isProductSoldOut ? 'Producto agotado' : 'Agregar a mi pedido';
    return;
  }

  const sizeObj = product.tallas.find((t) => t.talla === state.modal.selectedSize);
  const stockReal = sizeObj ? sizeObj.stock : 0;
  const inCart = getCartQtyFor(product.id, state.modal.selectedSize);
  const remaining = Math.max(0, stockReal - inCart);

  els.modalSizeHint.textContent = `Talla ${state.modal.selectedSize}`;
  els.modalQtySection.hidden = false;

  if (remaining <= 0) {
    els.modalQtyVal.textContent = '0';
    els.modalQtyMinus.disabled = true;
    els.modalQtyPlus.disabled = true;
    els.modalQtyNote.textContent = `Ya tienes el máximo disponible (${stockReal}) en tu pedido.`;
    els.modalAddToCart.disabled = true;
    els.modalAddToCart.textContent = 'Máximo alcanzado en tu bolsa';
    return;
  }

  if (state.modal.qty > remaining) state.modal.qty = remaining;
  if (state.modal.qty < 1) state.modal.qty = 1;

  els.modalQtyVal.textContent = String(state.modal.qty);
  els.modalQtyMinus.disabled = state.modal.qty <= 1;
  els.modalQtyPlus.disabled = state.modal.qty >= remaining;
  els.modalQtyNote.textContent =
    inCart > 0
      ? `Ya tienes ${inCart} en tu bolsa (stock máximo: ${stockReal}).`
      : `Disponible: ${stockReal} unidad(es).`;

  els.modalAddToCart.disabled = false;
  els.modalAddToCart.textContent = 'Agregar a mi pedido';
}

function handleAddToCart() {
  const product = state.modal.product;
  if (!product || product.stock_total <= 0 || !state.modal.selectedSize) return;

  const sizeObj = product.tallas.find((t) => t.talla === state.modal.selectedSize);
  if (!sizeObj || sizeObj.stock <= 0) {
    els.modalFeedback.textContent = 'Esta talla acaba de agotarse.';
    els.modalFeedback.hidden = false;
    return;
  }

  const existing = state.cart.find(
    (c) => c.producto_id === product.id && c.talla.toLowerCase() === sizeObj.talla.toLowerCase()
  );
  const currentInCart = existing ? existing.cantidad : 0;
  if (currentInCart + state.modal.qty > sizeObj.stock) {
    els.modalFeedback.textContent = `Solo hay ${sizeObj.stock} unidad(es) disponibles en talla ${sizeObj.talla}.`;
    els.modalFeedback.hidden = false;
    return;
  }

  if (existing) {
    existing.cantidad += state.modal.qty;
    existing.precio_bs = product.precio_bs;
    existing.nombre = product.nombre;
    existing.foto = product.fotos[0] || '';
    existing.max_stock = sizeObj.stock;
  } else {
    state.cart.push({
      producto_id: product.id,
      nombre: product.nombre,
      precio_bs: product.precio_bs,
      talla: sizeObj.talla,
      cantidad: state.modal.qty,
      foto: product.fotos[0] || '',
      max_stock: sizeObj.stock
    });
  }

  saveCart();
  renderCart();
  closeProductModal();
  showToast(`Agregado: ${product.nombre} (${sizeObj.talla})`);
}

/* --------------------------------------------------------------------------
   Carrito (localStorage) y Pedido por WhatsApp con Validación Real
   -------------------------------------------------------------------------- */

function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CART);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && item.producto_id && item.talla)
      .map((item) => ({
        producto_id: String(item.producto_id),
        nombre: String(item.nombre || 'Prenda SECRET LOVE'),
        precio_bs: Number(item.precio_bs) || 0,
        talla: String(item.talla),
        cantidad: Math.max(1, parseInt(item.cantidad, 10) || 1),
        foto: String(item.foto || ''),
        max_stock: Math.max(1, parseInt(item.max_stock, 10) || 99)
      }));
  } catch (e) {
    return [];
  }
}

function saveCart() {
  try {
    localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(state.cart));
  } catch (e) {
    console.warn('No se pudo guardar el carrito en localStorage:', e);
  }
}

function syncCartStockFromProducts() {
  if (state.products.length === 0 || state.cart.length === 0) return;
  let changed = false;

  state.cart.forEach((item) => {
    const prod = state.products.find((p) => p.id === item.producto_id);
    if (!prod) return;
    const tObj = prod.tallas.find((t) => t.talla.toLowerCase() === item.talla.toLowerCase());
    if (tObj) {
      item.precio_bs = prod.precio_bs;
      item.nombre = prod.nombre;
      if (prod.fotos[0]) item.foto = prod.fotos[0];
      item.max_stock = tObj.stock;
      if (tObj.stock > 0 && item.cantidad > tObj.stock) {
        item.cantidad = tObj.stock;
        changed = true;
      }
    }
  });

  if (changed) saveCart();
  renderCart();
}

function openCartDrawer() {
  els.cartAlert.hidden = true;
  renderCart();
  els.cartDrawer.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeCartDrawer() {
  els.cartDrawer.hidden = true;
  if (els.productModal.hidden) {
    document.body.style.overflow = '';
  }
}

function renderCart() {
  const totalItems = state.cart.reduce((sum, item) => sum + item.cantidad, 0);
  const totalBs = state.cart.reduce((sum, item) => sum + item.precio_bs * item.cantidad, 0);

  if (els.headerCartCount) els.headerCartCount.textContent = String(totalItems);
  if (els.floatingCartCount) els.floatingCartCount.textContent = String(totalItems);

  if (els.cartDrawerSubtitle) {
    els.cartDrawerSubtitle.textContent =
      totalItems === 1 ? '1 prenda seleccionada' : `${totalItems} prendas seleccionadas`;
  }

  if (els.cartTotalAmount) {
    els.cartTotalAmount.textContent = formatBs(totalBs);
  }

  if (!els.cartItemsContainer) return;
  els.cartItemsContainer.innerHTML = '';

  if (state.cart.length === 0) {
    els.cartDrawerFooter.hidden = true;
    const empty = document.createElement('div');
    empty.className = 'cart-empty';
    const h3 = document.createElement('h3');
    h3.textContent = 'Tu pedido está vacío';
    const p = document.createElement('p');
    p.textContent = 'Explora la colección y elige tus prendas y tallas favoritas.';
    empty.append(h3, p);
    els.cartItemsContainer.appendChild(empty);
    return;
  }

  els.cartDrawerFooter.hidden = false;

  state.cart.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'cart-item';

    const imgWrap = document.createElement('div');
    imgWrap.className = 'cart-item__img-wrap';
    if (item.foto) {
      const img = document.createElement('img');
      img.src = item.foto;
      img.alt = item.nombre;
      imgWrap.appendChild(img);
    }

    const info = document.createElement('div');
    info.className = 'cart-item__info';

    const top = document.createElement('div');
    top.className = 'cart-item__top';
    const name = document.createElement('h4');
    name.className = 'cart-item__name';
    name.textContent = item.nombre;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'cart-item__remove';
    removeBtn.setAttribute('aria-label', `Eliminar ${item.nombre}`);
    removeBtn.textContent = 'Eliminar';
    removeBtn.addEventListener('click', () => {
      state.cart.splice(index, 1);
      saveCart();
      renderCart();
      els.cartAlert.hidden = true;
    });
    top.append(name, removeBtn);

    const meta = document.createElement('div');
    meta.className = 'cart-item__meta';
    meta.textContent = `Talla: ${item.talla} · ${formatBs(item.precio_bs)} c/u`;

    const bottom = document.createElement('div');
    bottom.className = 'cart-item__bottom';

    const qtyWrap = document.createElement('div');
    qtyWrap.className = 'qty-stepper cart-item__qty';

    const minusBtn = document.createElement('button');
    minusBtn.type = 'button';
    minusBtn.className = 'qty-stepper__btn';
    minusBtn.textContent = '−';
    minusBtn.disabled = item.cantidad <= 1;
    minusBtn.setAttribute('aria-label', 'Disminuir cantidad');
    minusBtn.addEventListener('click', () => {
      if (item.cantidad > 1) {
        item.cantidad -= 1;
        saveCart();
        renderCart();
        els.cartAlert.hidden = true;
      }
    });

    const qtyVal = document.createElement('span');
    qtyVal.className = 'qty-stepper__val';
    qtyVal.textContent = String(item.cantidad);

    const plusBtn = document.createElement('button');
    plusBtn.type = 'button';
    plusBtn.className = 'qty-stepper__btn';
    plusBtn.textContent = '+';
    plusBtn.disabled = item.cantidad >= item.max_stock;
    plusBtn.setAttribute('aria-label', 'Aumentar cantidad');
    plusBtn.addEventListener('click', () => {
      if (item.cantidad < item.max_stock) {
        item.cantidad += 1;
        saveCart();
        renderCart();
        els.cartAlert.hidden = true;
      }
    });

    qtyWrap.append(minusBtn, qtyVal, plusBtn);

    const subtotal = document.createElement('span');
    subtotal.className = 'cart-item__subtotal';
    subtotal.textContent = formatBs(item.precio_bs * item.cantidad);

    bottom.append(qtyWrap, subtotal);
    info.append(top, meta, bottom);
    row.append(imgWrap, info);
    els.cartItemsContainer.appendChild(row);
  });
}

async function handleCheckoutWhatsapp() {
  if (state.cart.length === 0) return;

  els.cartAlert.hidden = true;
  els.checkoutWhatsappBtn.disabled = true;
  const originalLabel = els.checkoutWhatsappBtn.textContent;
  els.checkoutWhatsappBtn.textContent = 'Verificando disponibilidad...';

  try {
    const [configSnap, catSnap, ...prodSnaps] = await Promise.all([
      getDoc(doc(db, COLLECTIONS.CONFIGURACION, COLLECTIONS.CONFIG_DOC_ID)),
      getDocs(collection(db, COLLECTIONS.CATEGORIAS)),
      ...state.cart.map((item) => getDoc(doc(db, COLLECTIONS.PRODUCTOS, item.producto_id)))
    ]);

    const configData = configSnap.exists() ? configSnap.data() : {};
    const whatsapp = String(configData.whatsapp_numero || '').replace(/\D/g, '');
    if (!whatsapp || whatsapp.length < 8) {
      els.cartAlert.textContent =
        'El número de WhatsApp de la boutique aún no está configurado en el panel administrativo.';
      els.cartAlert.hidden = false;
      return;
    }

    const activeCatIds = new Set();
    catSnap.forEach((cDoc) => {
      const d = cDoc.data() || {};
      if (d.activa !== false) activeCatIds.add(cDoc.id);
    });

    const issues = [];
    const verifiedItems = [];
    const survivingCart = [];

    state.cart.forEach((cartItem, idx) => {
      const pSnap = prodSnaps[idx];
      if (!pSnap || !pSnap.exists()) {
        issues.push(`Se retiró "${cartItem.nombre}" porque ya no está disponible.`);
        return;
      }

      const pData = pSnap.data() || {};
      const estado = String(pData.estado || 'activo').toLowerCase();
      if (estado !== 'activo' || !activeCatIds.has(String(pData.categoria_id || ''))) {
        issues.push(`Se retiró "${pData.nombre || cartItem.nombre}" porque ya no se encuentra activo.`);
        return;
      }

      const tallas = normalizeSizes(pData.tallas);
      const tMatch = tallas.find((t) => t.talla.toLowerCase() === cartItem.talla.toLowerCase());

      if (!tMatch || tMatch.stock <= 0) {
        issues.push(`Se retiró "${pData.nombre}" (talla ${cartItem.talla}) porque se agotó.`);
        return;
      }

      if (cartItem.cantidad > tMatch.stock) {
        cartItem.max_stock = tMatch.stock;
        cartItem.cantidad = tMatch.stock;
        survivingCart.push(cartItem);
        issues.push(
          `"${pData.nombre}" (talla ${tMatch.talla}) ajustado a ${tMatch.stock} unidad(es) disponibles.`
        );
        return;
      }

      const precioReal = Number(pData.precio_bs) || 0;
      cartItem.precio_bs = precioReal;
      cartItem.nombre = String(pData.nombre || cartItem.nombre);
      cartItem.max_stock = tMatch.stock;
      survivingCart.push(cartItem);

      verifiedItems.push({
        nombre: cartItem.nombre,
        talla: tMatch.talla,
        cantidad: cartItem.cantidad,
        precio_bs: precioReal,
        subtotal: Math.round((precioReal * cartItem.cantidad + Number.EPSILON) * 100) / 100
      });
    });

    state.cart = survivingCart;
    saveCart();
    renderCart();

    if (issues.length > 0) {
      els.cartAlert.textContent =
        'Actualizamos la disponibilidad de tu pedido: ' + issues.join(' ');
      els.cartAlert.hidden = false;
      loadStorefront();
      return;
    }

    const total = verifiedItems.reduce((sum, i) => sum + i.subtotal, 0);
    const lines = [
      'Hola *SECRET LOVE*, me gustaría realizar el siguiente pedido:',
      ''
    ];

    verifiedItems.forEach((item) => {
      lines.push(`• *${item.nombre}*`);
      lines.push(
        `  Talla: ${item.talla} | Cantidad: ${item.cantidad} | Subtotal: ${formatBs(item.subtotal)}`
      );
    });

    lines.push('');
    lines.push(`*Total estimado:* ${formatBs(total)}`);
    lines.push('');
    lines.push('_Pedido enviado con total discreción desde la tienda web._');

    const waUrl = `https://wa.me/${whatsapp}?text=${encodeURIComponent(lines.join('\n'))}`;
    const opened = window.open(waUrl, '_blank', 'noopener,noreferrer');
    if (!opened) {
      window.location.href = waUrl;
    }
  } catch (err) {
    console.error('Error validando carrito:', err);
    els.cartAlert.textContent =
      'No pudimos verificar el stock en este momento. Intenta nuevamente.';
    els.cartAlert.hidden = false;
  } finally {
    els.checkoutWhatsappBtn.disabled = false;
    els.checkoutWhatsappBtn.textContent = originalLabel;
  }
}

/* --------------------------------------------------------------------------
   Eventos e Inicialización
   -------------------------------------------------------------------------- */

function bindEvents() {
  if (els.footerYear) {
    els.footerYear.textContent = String(new Date().getFullYear());
  }

  els.headerCartTrigger?.addEventListener('click', openCartDrawer);
  els.floatingCartBtn?.addEventListener('click', openCartDrawer);
  els.cartDrawerClose?.addEventListener('click', closeCartDrawer);

  els.cartDrawer?.addEventListener('click', (e) => {
    if (e.target === els.cartDrawer) closeCartDrawer();
  });

  els.productModalClose?.addEventListener('click', closeProductModal);
  els.productModal?.addEventListener('click', (e) => {
    if (e.target === els.productModal) closeProductModal();
  });

  els.galleryPrev?.addEventListener('click', () => {
    state.modal.photoIndex -= 1;
    renderModalGallery();
  });
  els.galleryNext?.addEventListener('click', () => {
    state.modal.photoIndex += 1;
    renderModalGallery();
  });

  els.modalQtyMinus?.addEventListener('click', () => {
    if (state.modal.qty > 1) {
      state.modal.qty -= 1;
      renderModalSizesAndQty();
    }
  });
  els.modalQtyPlus?.addEventListener('click', () => {
    state.modal.qty += 1;
    renderModalSizesAndQty();
  });

  els.modalAddToCart?.addEventListener('click', handleAddToCart);
  els.checkoutWhatsappBtn?.addEventListener('click', handleCheckoutWhatsapp);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.productModal.hidden) closeProductModal();
      if (!els.cartDrawer.hidden) closeCartDrawer();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  state.cart = loadCart();
  applyBrandConfig();
  bindEvents();
  renderCart();
  loadStorefront();
});

/* ==========================================================================
   ALTITUD — Main Management Panel SPA Logic (index.html)
   ========================================================================== */

(function () {
  'use strict';

  const {
    Store,
    Scanner,
    formatCurrency,
    formatDateTime,
    escapeHtml,
    compressImageToBase64,
    showToast,
  } = window.Altitud;

  let currentView = 'dashboard';
  let activeGenderFilter = 'Todos';
  let uploadedArticlePhoto = '';

  /* ---------- Navigation ---------- */
  function navigateTo(viewName) {
    currentView = viewName;

    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });

    document.querySelectorAll('.dock-nav-btn, .sidebar-nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderCurrentView() {
    if (currentView === 'dashboard') renderDashboard();
    else if (currentView === 'inventario') renderInventory();
    else if (currentView === 'clientes') renderClients();
    else if (currentView === 'ventas') renderSalesHistory();
    else if (currentView === 'proveedores') renderSuppliers();
  }

  /* ---------- Modals ---------- */
  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('open');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  }

  /* ---------- 1. DASHBOARD ---------- */
  function renderDashboard() {
    const products = Store.getProducts();
    const sales = Store.getSales();
    const clients = Store.getClients();

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const monthStr = now.toISOString().slice(0, 7);

    let todaySales = 0;
    let monthSales = 0;
    sales.forEach((s) => {
      const d = (s.date || '').slice(0, 10);
      if (d === todayStr) todaySales += s.total;
      if ((s.date || '').slice(0, 7) === monthStr) monthSales += s.total;
    });

    document.getElementById('dashTodaySales').textContent = formatCurrency(todaySales);
    document.getElementById('dashMonthSales').textContent = formatCurrency(monthSales);
    document.getElementById('dashOrdersCount').textContent = sales.length;

    // Mini 7-day bar chart
    const barsEl = document.getElementById('dashMiniBars');
    const dailyTotals = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const sum = sales
        .filter((s) => (s.date || '').slice(0, 10) === key)
        .reduce((acc, s) => acc + s.total, 0);
      dailyTotals.push(sum);
    }
    const maxVal = Math.max(...dailyTotals, 1);
    barsEl.innerHTML = dailyTotals
      .map((val, idx) => {
        const pct = Math.max(18, Math.round((val / maxVal) * 100));
        return `<div class="mini-bar ${idx === 6 ? 'active' : ''}" style="height:${pct}%" title="${formatCurrency(val)}"></div>`;
      })
      .join('');

    // Stock status & KPIs
    let totalUnits = 0;
    let totalValue = 0;
    let inStockCount = 0;
    let lowStockCount = 0;
    let outStockCount = 0;
    const lowStockItems = [];

    products.forEach((p) => {
      const qty = parseInt(p.stock, 10) || 0;
      totalUnits += qty;
      totalValue += qty * (Number(p.price) || 0);
      if (qty === 0) {
        outStockCount++;
        lowStockItems.push(p);
      } else if (qty <= 5) {
        lowStockCount++;
        lowStockItems.push(p);
      } else {
        inStockCount++;
      }
    });

    document.getElementById('statInStock').textContent = inStockCount;
    document.getElementById('statLowStock').textContent = lowStockCount;
    document.getElementById('statOutStock').textContent = outStockCount;
    document.getElementById('dashTotalUnits').textContent = totalUnits;
    document.getElementById('dashInventoryValue').textContent = formatCurrency(totalValue);
    document.getElementById('dashLowAlertsCount').textContent = lowStockItems.length;
    document.getElementById('dashSkuCount').textContent = products.length;
    document.getElementById('dashClientsCount').textContent = clients.length;

    // Donut ring (circumference ~ 289)
    const totalSkus = Math.max(products.length, 1);
    const inRatio = inStockCount / totalSkus;
    const dashOffset = 289 * (1 - inRatio);
    const donutArc = document.getElementById('donutArcIn');
    if (donutArc) donutArc.style.strokeDashoffset = dashOffset.toFixed(1);

    // Alerts list
    const alertsEl = document.getElementById('dashAlertsList');
    if (lowStockItems.length === 0) {
      alertsEl.innerHTML = `<div class="empty-state"><p>Todo el inventario tiene stock saludable.</p></div>`;
    } else {
      alertsEl.innerHTML = lowStockItems
        .slice(0, 5)
        .map(
          (p) => `
          <div class="list-item-card">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" class="cart-item-thumb" />
            <div class="list-item-main">
              <div class="list-item-title">${escapeHtml(p.name)}</div>
              <div class="list-item-sub">Talla ${escapeHtml(p.size)} · ${escapeHtml(p.color)}</div>
            </div>
            <div class="list-item-right" style="display:flex; align-items:center; gap:8px;">
              <span class="stock-badge ${p.stock === 0 ? 'out' : 'low'}">
                ${p.stock === 0 ? 'Agotado' : `${p.stock} uds`}
              </span>
              <button class="btn btn-yellow btn-sm" data-restock-id="${escapeHtml(p.id)}">+ Stock</button>
            </div>
          </div>`
        )
        .join('');
    }
  }

  /* ---------- 2. INVENTARIO ---------- */
  function getProductSizesMap(p) {
    if (p.sizes && typeof p.sizes === 'object' && Object.keys(p.sizes).length > 0) {
      return p.sizes;
    }
    return { [p.size || 'U']: parseInt(p.stock, 10) || 0 };
  }

  function populateInventoryFilterOptions(products) {
    const sizeSelect = document.getElementById('invFilterSize');
    const colorSelect = document.getElementById('invFilterColor');
    const currentSize = sizeSelect.value;
    const currentColor = colorSelect.value;

    const sizesSet = new Set();
    products.forEach((p) => {
      Object.keys(getProductSizesMap(p)).forEach((sz) => sizesSet.add(sz));
    });
    const sizes = [...sizesSet];
    const colors = [...new Set(products.map((p) => p.color).filter(Boolean))];

    sizeSelect.innerHTML =
      `<option value="">Talla: Todas</option>` +
      sizes.map((s) => `<option value="${escapeHtml(s)}">Talla: ${escapeHtml(s)}</option>`).join('');
    colorSelect.innerHTML =
      `<option value="">Color: Todos</option>` +
      colors.map((c) => `<option value="${escapeHtml(c)}">Color: ${escapeHtml(c)}</option>`).join('');

    if (sizes.includes(currentSize)) sizeSelect.value = currentSize;
    if (colors.includes(currentColor)) colorSelect.value = currentColor;
  }

  function renderInventory() {
    const products = Store.getProducts();
    populateInventoryFilterOptions(products);

    const query = (document.getElementById('invSearchInput').value || '').trim().toLowerCase();
    const sizeFilter = document.getElementById('invFilterSize').value;
    const colorFilter = document.getElementById('invFilterColor').value;
    const stockFilter = document.getElementById('invFilterStock').value;

    const filtered = products.filter((p) => {
      const sizesMap = getProductSizesMap(p);
      const matchesQuery =
        !query ||
        p.name.toLowerCase().includes(query) ||
        p.barcode.toLowerCase().includes(query);
      const matchesGender = activeGenderFilter === 'Todos' || p.gender === activeGenderFilter;
      const matchesSize = !sizeFilter || Object.prototype.hasOwnProperty.call(sizesMap, sizeFilter);
      const matchesColor = !colorFilter || p.color === colorFilter;
      let matchesStock = true;
      if (stockFilter === 'available') matchesStock = p.stock > 0;
      else if (stockFilter === 'low') matchesStock = p.stock > 0 && p.stock <= 5;
      else if (stockFilter === 'out') matchesStock = p.stock === 0;

      return matchesQuery && matchesGender && matchesSize && matchesColor && matchesStock;
    });

    document.getElementById('invCountLabel').textContent = `${filtered.length} de ${products.length} prendas`;

    const grid = document.getElementById('invProductsGrid');
    if (filtered.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;"><p>No se encontraron prendas con esos filtros.</p></div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((p) => {
        const sizesMap = getProductSizesMap(p);
        const sizeEntries = Object.entries(sizesMap);
        const stockClass = p.stock === 0 ? 'out' : p.stock <= 5 ? 'low' : '';
        const cardClass = p.stock === 0 ? 'out-of-stock' : p.stock <= 5 ? 'low-stock' : '';
        const stockLabel = p.stock === 0 ? 'Agotado' : `Total: ${p.stock}`;
        const sizesBadgesHtml = sizeEntries
          .map(
            ([sz, qty]) =>
              `<span class="card-size-pill ${qty <= 0 ? 'empty' : ''}">${escapeHtml(sz)}: ${qty}</span>`
          )
          .join('');
        return `
          <article class="product-card ${cardClass}" data-product-id="${escapeHtml(p.id)}">
            <div class="product-card-top">
              <span class="gender-tag">${escapeHtml(p.gender)}</span>
              <span class="size-tag">${sizeEntries.length} ${sizeEntries.length === 1 ? 'talla' : 'tallas'}</span>
            </div>
            <div class="product-thumb">
              <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" />
            </div>
            <div class="product-info">
              <div class="product-name">${escapeHtml(p.name)}</div>
              <div class="product-meta">${escapeHtml(p.color)}</div>
              <div class="card-sizes-row">${sizesBadgesHtml}</div>
              <div class="product-barcode">${escapeHtml(p.barcode)}</div>
            </div>
            <div class="product-footer">
              <span class="product-price">${formatCurrency(p.price)}</span>
              <span class="stock-badge ${stockClass}">${stockLabel}</span>
            </div>
          </article>`;
      })
      .join('');
  }

  /* ---------- Product Detail Modal ---------- */
  let activeDetailProductId = '';
  let activeDetailSize = '';

  function openProductDetailModal(productId) {
    const prod = Store.findProductById(productId);
    if (!prod) return;

    activeDetailProductId = prod.id;
    const sizesMap = getProductSizesMap(prod);
    const sizeEntries = Object.entries(sizesMap);
    activeDetailSize = sizeEntries.length > 0 ? sizeEntries[0][0] : 'S';

    document.getElementById('detailProductImg').src = prod.image || '';
    document.getElementById('detailProductImg').alt = prod.name;
    document.getElementById('detailGenderBadge').textContent = prod.gender;

    const stockBadge = document.getElementById('detailStockBadge');
    stockBadge.className = `stock-badge ${prod.stock === 0 ? 'out' : prod.stock <= 5 ? 'low' : ''}`;
    stockBadge.textContent = prod.stock === 0 ? 'Agotado' : prod.stock <= 5 ? 'Stock bajo' : 'Disponible';

    document.getElementById('detailProductName').textContent = prod.name;
    document.getElementById('detailProductDesc').textContent =
      prod.description && prod.description.trim()
        ? prod.description.trim()
        : `Prenda ${prod.gender.toLowerCase()} · Color ${prod.color}`;

    document.getElementById('detailProductBarcode').textContent = prod.barcode;
    document.getElementById('detailTotalStock').textContent = `${prod.stock} uds`;
    document.getElementById('detailProductPrice').textContent = formatCurrency(prod.price);

    function renderDetailSizes() {
      const circlesEl = document.getElementById('detailSizeCircles');
      circlesEl.innerHTML = sizeEntries
        .map(
          ([sz]) =>
            `<button type="button" class="size-circle-btn ${sz === activeDetailSize ? 'active' : ''}" data-detail-size="${escapeHtml(sz)}">${escapeHtml(sz)}</button>`
        )
        .join('');

      const qtyForSize = sizesMap[activeDetailSize] ?? 0;
      const box = document.getElementById('detailSelectedSizeStock');
      box.innerHTML = `
        <span>Existencias en talla <strong>${escapeHtml(activeDetailSize)}</strong></span>
        <span class="stock-badge ${qtyForSize === 0 ? 'out' : qtyForSize <= 5 ? 'low' : ''}">
          ${qtyForSize === 0 ? 'Agotado' : `${qtyForSize} disponibles`}
        </span>`;
    }

    renderDetailSizes();

    const circlesEl = document.getElementById('detailSizeCircles');
    circlesEl.onclick = (e) => {
      const btn = e.target.closest('[data-detail-size]');
      if (!btn) return;
      activeDetailSize = btn.dataset.detailSize;
      renderDetailSizes();
    };

    openModal('productDetailModal');
  }

  /* ---------- Restock Modal ---------- */
  function openRestockModal(preselectedProductId = '') {
    const products = Store.getProducts();
    const select = document.getElementById('restockProductSelect');
    const qtyInput = document.getElementById('restockQtyInput');
    qtyInput.value = '';

    if (products.length === 0) {
      showToast('Primero registra un artículo en el catálogo', 'error');
      return;
    }

    select.innerHTML = products
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.size)} · ${escapeHtml(p.barcode)})</option>`
      )
      .join('');

    if (preselectedProductId) select.value = preselectedProductId;
    updateRestockInfoPreview();
    openModal('restockModal');
  }

  function updateRestockInfoPreview() {
    const id = document.getElementById('restockProductSelect').value;
    const prod = Store.findProductById(id);
    const box = document.getElementById('restockCurrentInfo');
    const sizeSelect = document.getElementById('restockSizeSelect');
    if (!prod) {
      box.style.display = 'none';
      return;
    }
    const sizesMap = getProductSizesMap(prod);
    const allSizes = [...new Set([...Object.keys(sizesMap), 'XS', 'S', 'M', 'L', 'XL', 'XXL'])];
    sizeSelect.innerHTML = allSizes
      .map((sz) => {
        const cur = sizesMap[sz] ?? 0;
        return `<option value="${escapeHtml(sz)}">${escapeHtml(sz)} (actual: ${cur})</option>`;
      })
      .join('');

    box.style.display = 'block';
    const breakdown = Object.entries(sizesMap)
      .map(([sz, qty]) => `<span class="card-size-pill">${escapeHtml(sz)}: ${qty}</span>`)
      .join('');
    box.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:0.86rem;">
        <div>
          <strong>${escapeHtml(prod.name)}</strong> (${escapeHtml(prod.color)})
          <div class="card-sizes-row">${breakdown}</div>
        </div>
        <span class="stock-badge">Total: ${prod.stock}</span>
      </div>`;
  }

  /* ---------- 3. ARTÍCULOS (Nuevo Artículo) ---------- */
  function initArticleForm() {
    const sizePills = document.getElementById('artSizePills');
    const sizesQtyList = document.getElementById('artSizesQtyList');
    const totalBadge = document.getElementById('artTotalStockBadge');
    let selectedSizes = { S: 5 };

    function renderSelectedSizesInputs() {
      const entries = Object.entries(selectedSizes);
      sizePills.querySelectorAll('.size-circle-btn').forEach((btn) => {
        btn.classList.toggle('active', Object.prototype.hasOwnProperty.call(selectedSizes, btn.dataset.size));
      });

      if (entries.length === 0) {
        sizesQtyList.innerHTML = `<div style="grid-column:1/-1; font-size:0.82rem; color:var(--ink-secondary);">Selecciona al menos una talla arriba.</div>`;
        totalBadge.textContent = 'Total: 0 uds';
        return;
      }

      sizesQtyList.innerHTML = entries
        .map(
          ([sz, qty]) => `
          <div class="size-qty-chip">
            <strong>${escapeHtml(sz)}</strong>
            <input type="number" min="0" step="1" value="${qty}" data-size-qty="${escapeHtml(sz)}" aria-label="Cantidad talla ${escapeHtml(sz)}" />
          </div>`
        )
        .join('');

      const sum = entries.reduce((acc, [, q]) => acc + (parseInt(q, 10) || 0), 0);
      totalBadge.textContent = `Total: ${sum} uds`;
    }

    renderSelectedSizesInputs();

    sizePills.addEventListener('click', (e) => {
      const btn = e.target.closest('.size-circle-btn');
      if (!btn) return;
      const sz = btn.dataset.size;
      if (Object.prototype.hasOwnProperty.call(selectedSizes, sz)) {
        if (Object.keys(selectedSizes).length === 1) {
          showToast('Debe quedar al menos una talla seleccionada', 'error');
          return;
        }
        delete selectedSizes[sz];
      } else {
        selectedSizes[sz] = 1;
      }
      renderSelectedSizesInputs();
    });

    sizesQtyList.addEventListener('input', (e) => {
      const inp = e.target.closest('[data-size-qty]');
      if (!inp) return;
      const sz = inp.dataset.sizeQty;
      selectedSizes[sz] = Math.max(0, parseInt(inp.value, 10) || 0);
      const sum = Object.values(selectedSizes).reduce((acc, q) => acc + (parseInt(q, 10) || 0), 0);
      totalBadge.textContent = `Total: ${sum} uds`;
    });

    const genderControl = document.getElementById('artGenderControl');
    const genderInput = document.getElementById('artGender');
    genderControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.segment-btn');
      if (!btn) return;
      genderControl.querySelectorAll('.segment-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      genderInput.value = btn.dataset.gender;
    });

    const photoInput = document.getElementById('artPhotoInput');
    const photoPreview = document.getElementById('artPhotoPreview');
    const photoPlaceholder = document.getElementById('artPhotoPlaceholder');

    photoInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        uploadedArticlePhoto = await compressImageToBase64(file, 480, 0.72);
        photoPreview.src = uploadedArticlePhoto;
        photoPreview.style.display = 'block';
        photoPlaceholder.style.display = 'none';
      } catch (err) {
        showToast(err.message || 'Error procesando la imagen', 'error');
      }
    });

    document.getElementById('btnScanArticleBarcode').addEventListener('click', () => {
      Scanner.open((code) => {
        document.getElementById('artBarcode').value = code;
        showToast(`Código escaneado: ${code}`);
      });
    });

    document.getElementById('newArticleForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = e.target.querySelector('button[type="submit"]');
      const barcode = document.getElementById('artBarcode').value.trim();
      const name = document.getElementById('artName').value.trim();
      const price = parseFloat(document.getElementById('artPrice').value);
      const color = document.getElementById('artColor').value.trim();
      const gender = document.getElementById('artGender').value;
      const description = document.getElementById('artDescription').value.trim();

      if (Object.keys(selectedSizes).length === 0) {
        showToast('Selecciona al menos una talla', 'error');
        return;
      }

      if (Store.findProductByBarcode(barcode)) {
        showToast('Ya existe una prenda con ese código de barras', 'error');
        return;
      }

      try {
        submitBtn.disabled = true;
        await Store.addProduct({
          barcode,
          name,
          price,
          sizes: { ...selectedSizes },
          color,
          gender,
          description,
          image: uploadedArticlePhoto,
        });

        // Reset form
        e.target.reset();
        uploadedArticlePhoto = '';
        photoPreview.style.display = 'none';
        photoPlaceholder.style.display = 'block';
        selectedSizes = { S: 5 };
        renderSelectedSizesInputs();
        genderInput.value = 'Masculino';
        genderControl.querySelectorAll('.segment-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.gender === 'Masculino');
        });

        showToast('Prenda guardada en el inventario');
        navigateTo('inventario');
      } catch (err) {
        showToast(err.message || 'No se pudo guardar la prenda', 'error');
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  /* ---------- 4. CLIENTES ---------- */
  function renderClients() {
    const clients = Store.getClients();
    const q = (document.getElementById('clientsSearchInput').value || '').trim().toLowerCase();

    const filtered = clients.filter((c) => {
      const full = `${c.cedula} ${c.firstName} ${c.lastName}`.toLowerCase();
      return !q || full.includes(q);
    });

    const listEl = document.getElementById('clientsList');
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state"><p>${
        clients.length === 0
          ? 'Aún no hay clientes registrados. Se crean automáticamente al registrar ventas en Caja POS.'
          : 'Sin resultados para esa búsqueda.'
      }</p></div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((c) => {
        const purchases = c.purchases || [];
        const totalSpent = purchases.reduce((acc, p) => acc + (p.total || 0), 0);
        const initials = `${(c.firstName || 'C')[0]}${(c.lastName || '')[0] || ''}`.toUpperCase();
        return `
          <div class="list-item-card clickable" data-client-id="${escapeHtml(c.id)}">
            <div class="avatar-badge">${escapeHtml(initials)}</div>
            <div class="list-item-main">
              <div class="list-item-title">${escapeHtml(c.firstName)} ${escapeHtml(c.lastName)}</div>
              <div class="list-item-sub">Cédula: ${escapeHtml(c.cedula)} · ${purchases.length} compra(s)</div>
            </div>
            <div class="list-item-right">
              <strong style="font-size:0.95rem;">${formatCurrency(totalSpent)}</strong>
              <div class="list-item-sub">Ver historial &rsaquo;</div>
            </div>
          </div>`;
      })
      .join('');
  }

  function openClientDetail(clientId) {
    const client = Store.getClients().find((c) => c.id === clientId);
    if (!client) return;

    document.getElementById('clientDetailName').textContent = `${client.firstName} ${client.lastName}`;
    document.getElementById('clientDetailCedula').textContent = `Cédula: ${client.cedula}`;

    const historyEl = document.getElementById('clientPurchasesHistory');
    const purchases = client.purchases || [];

    if (purchases.length === 0) {
      historyEl.innerHTML = `<div class="empty-state"><p>Sin compras registradas.</p></div>`;
    } else {
      historyEl.innerHTML = purchases
        .map(
          (p) => `
          <div class="panel-card" style="background: var(--bg-sand); padding: 14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <strong style="font-size:0.88rem;">Ticket ${escapeHtml(p.saleId)}</strong>
              <span style="font-size:0.76rem; color:var(--ink-secondary);">${formatDateTime(p.date)}</span>
            </div>
            <div class="stack-list" style="gap:6px;">
              ${(p.items || [])
                .map(
                  (it) => `
                <div style="display:flex; justify-content:space-between; font-size:0.84rem;">
                  <span>${it.qty}x ${escapeHtml(it.name)} (${escapeHtml(it.size)})</span>
                  <strong>${formatCurrency(it.subtotal)}</strong>
                </div>`
                )
                .join('')}
            </div>
            <div style="border-top:1px solid var(--border-subtle); margin-top:8px; padding-top:8px; display:flex; justify-content:space-between; font-weight:800;">
              <span>Total pagado</span>
              <span>${formatCurrency(p.total)}</span>
            </div>
          </div>`
        )
        .join('');
    }

    openModal('clientDetailModal');
  }

  /* ---------- 5. VENTAS ---------- */
  function renderSalesHistory() {
    const sales = Store.getSales();
    const listEl = document.getElementById('salesHistoryList');

    if (sales.length === 0) {
      listEl.innerHTML = `<div class="empty-state"><p>Aún no se han completado ventas. Abre el Punto de Venta para cobrar.</p></div>`;
      return;
    }

    listEl.innerHTML = sales
      .map(
        (s) => `
        <article class="panel-card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:10px;">
            <div>
              <div style="font-weight:800; font-size:0.96rem;">${escapeHtml(s.client.firstName)} ${escapeHtml(s.client.lastName)}</div>
              <div class="list-item-sub">C.I. ${escapeHtml(s.client.cedula)} · ${formatDateTime(s.date)}</div>
            </div>
            <div style="text-align:right;">
              <span class="stock-badge">${escapeHtml(s.id)}</span>
              <div style="font-weight:800; font-size:1.05rem; margin-top:4px;">${formatCurrency(s.total)}</div>
            </div>
          </div>
          <div style="background:var(--bg-sand); border-radius:12px; padding:10px 12px; display:flex; flex-direction:column; gap:5px;">
            ${(s.items || [])
              .map(
                (it) => `
              <div style="display:flex; justify-content:space-between; font-size:0.83rem;">
                <span>${it.qty}x ${escapeHtml(it.name)} · ${escapeHtml(it.size)}</span>
                <span style="font-weight:700;">${formatCurrency(it.subtotal)}</span>
              </div>`
              )
              .join('')}
          </div>
        </article>`
      )
      .join('');
  }

  /* ---------- 6. PROVEEDORES ---------- */
  function renderSuppliers() {
    const suppliers = Store.getSuppliers();
    const listEl = document.getElementById('suppliersList');

    if (suppliers.length === 0) {
      listEl.innerHTML = `<div class="empty-state"><p>No hay proveedores registrados.</p></div>`;
      return;
    }

    listEl.innerHTML = suppliers
      .map(
        (sup) => `
        <div class="list-item-card">
          <div class="avatar-badge dark">${escapeHtml((sup.company || 'P')[0].toUpperCase())}</div>
          <div class="list-item-main">
            <div class="list-item-title">${escapeHtml(sup.company)}</div>
            <div class="list-item-sub">${escapeHtml(sup.contact)} · ${escapeHtml(sup.phone)}</div>
            <div class="list-item-sub" style="color:var(--ink-primary); font-weight:600; margin-top:4px;">
              ${escapeHtml(sup.category)}${sup.notes ? ' — ' + escapeHtml(sup.notes) : ''}
            </div>
          </div>
          <button class="btn btn-sand btn-sm" data-edit-supplier="${escapeHtml(sup.id)}">Editar</button>
        </div>`
      )
      .join('');
  }

  function openSupplierModal(supplier = null) {
    document.getElementById('supplierModalTitle').textContent = supplier ? 'Editar proveedor' : 'Nuevo proveedor';
    document.getElementById('supId').value = supplier ? supplier.id : '';
    document.getElementById('supCompany').value = supplier ? supplier.company : '';
    document.getElementById('supContact').value = supplier ? supplier.contact : '';
    document.getElementById('supPhone').value = supplier ? supplier.phone : '';
    document.getElementById('supCategory').value = supplier ? supplier.category : '';
    document.getElementById('supNotes').value = supplier ? supplier.notes || '' : '';
    openModal('supplierModal');
  }

  /* ---------- Event Wiring ---------- */
  function initEvents() {
    // Nav buttons (bottom bar + sidebar + quick nav links)
    document.addEventListener('click', (e) => {
      const navBtn = e.target.closest('[data-view], [data-nav]');
      if (navBtn) {
        const target = navBtn.dataset.view || navBtn.dataset.nav;
        if (target) navigateTo(target);
      }

      const closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) closeModal(closeBtn.dataset.closeModal);

      if (e.target.classList.contains('modal-backdrop') && e.target.id !== 'scannerModal') {
        e.target.classList.remove('open');
      }

      const restockTrigger = e.target.closest('[data-restock-id]');
      if (restockTrigger) openRestockModal(restockTrigger.dataset.restockId);

      const productCard = e.target.closest('.product-card[data-product-id]');
      if (productCard) openProductDetailModal(productCard.dataset.productId);

      const clientCard = e.target.closest('[data-client-id]');
      if (clientCard) openClientDetail(clientCard.dataset.clientId);

      const editSupBtn = e.target.closest('[data-edit-supplier]');
      if (editSupBtn) {
        const sup = Store.getSuppliers().find((s) => s.id === editSupBtn.dataset.editSupplier);
        if (sup) openSupplierModal(sup);
      }
    });

    // Inventory filters & search
    document.getElementById('invSearchInput').addEventListener('input', renderInventory);
    document.getElementById('invFilterSize').addEventListener('change', renderInventory);
    document.getElementById('invFilterColor').addEventListener('change', renderInventory);
    document.getElementById('invFilterStock').addEventListener('change', renderInventory);

    document.querySelectorAll('[data-gender]').forEach((pill) => {
      if (!pill.classList.contains('filter-pill')) return;
      pill.addEventListener('click', () => {
        document.querySelectorAll('.filter-pill[data-gender]').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        activeGenderFilter = pill.dataset.gender;
        renderInventory();
      });
    });

    document.getElementById('invScanSearchBtn').addEventListener('click', () => {
      Scanner.open((code) => {
        document.getElementById('invSearchInput').value = code;
        renderInventory();
        showToast(`Buscando código: ${code}`);
      });
    });

    // Restock modal triggers
    document.getElementById('btnOpenRestockModal').addEventListener('click', () => openRestockModal());
    document.getElementById('dashBtnAddStock').addEventListener('click', () => openRestockModal());
    document.getElementById('restockProductSelect').addEventListener('change', updateRestockInfoPreview);

    document.getElementById('btnDetailRestock').addEventListener('click', () => {
      closeModal('productDetailModal');
      openRestockModal(activeDetailProductId);
      const sizeSelect = document.getElementById('restockSizeSelect');
      if (sizeSelect && activeDetailSize) sizeSelect.value = activeDetailSize;
    });

    document.getElementById('btnScanRestock').addEventListener('click', () => {
      Scanner.open((code) => {
        const found = Store.findProductByBarcode(code);
        if (!found) {
          showToast(`No hay prenda con código ${code}`, 'error');
          return;
        }
        document.getElementById('restockProductSelect').value = found.id;
        updateRestockInfoPreview();
        showToast(`Seleccionado: ${found.name}`);
      });
    });

    document.getElementById('restockForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const prodId = document.getElementById('restockProductSelect').value;
      const size = document.getElementById('restockSizeSelect').value;
      const qty = parseInt(document.getElementById('restockQtyInput').value, 10);
      try {
        const updated = await Store.addStock(prodId, qty, size);
        if (updated) {
          closeModal('restockModal');
          showToast(`+${qty} uds (Talla ${size}) agregadas a ${updated.name}`);
          renderCurrentView();
        }
      } catch (err) {
        showToast(err.message || 'Error al actualizar stock', 'error');
      }
    });

    // Clients search
    document.getElementById('clientsSearchInput').addEventListener('input', renderClients);

    // Suppliers modal
    document.getElementById('btnNewSupplier').addEventListener('click', () => openSupplierModal(null));
    document.getElementById('supplierForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await Store.upsertSupplier({
          id: document.getElementById('supId').value || undefined,
          company: document.getElementById('supCompany').value,
          contact: document.getElementById('supContact').value,
          phone: document.getElementById('supPhone').value,
          category: document.getElementById('supCategory').value,
          notes: document.getElementById('supNotes').value,
        });
        closeModal('supplierModal');
        showToast('Proveedor guardado');
        renderSuppliers();
      } catch (err) {
        showToast(err.message || 'No se pudo guardar el proveedor', 'error');
      }
    });

    // Scanner modal controls
    document.getElementById('btnCloseScanner').addEventListener('click', () => Scanner.close());
    document.getElementById('btnScannerManualSubmit').addEventListener('click', () => Scanner.submitManual());
    document.getElementById('btnScannerManualTrigger').addEventListener('click', () => Scanner.submitManual());

    // Mobile Floating '+' Quick Menu
    const fabBtn = document.getElementById('dockFabBtn');
    const quickMenu = document.getElementById('mobileQuickMenu');
    const quickBackdrop = document.getElementById('quickMenuBackdrop');
    const dockWrap = document.querySelector('.bottom-dock-wrap');

    function setQuickMenuOpen(isOpen) {
      if (!fabBtn || !quickMenu || !quickBackdrop || !dockWrap) return;
      fabBtn.classList.toggle('open', isOpen);
      fabBtn.setAttribute('aria-expanded', String(isOpen));
      quickMenu.classList.toggle('open', isOpen);
      quickBackdrop.classList.toggle('open', isOpen);
      dockWrap.classList.toggle('menu-open', isOpen);
    }

    if (fabBtn) {
      fabBtn.addEventListener('click', () => {
        setQuickMenuOpen(!quickMenu.classList.contains('open'));
      });
    }
    if (quickBackdrop) {
      quickBackdrop.addEventListener('click', () => setQuickMenuOpen(false));
    }

    document.addEventListener('click', (e) => {
      const quickNav = e.target.closest('[data-quick-nav]');
      if (quickNav) {
        setQuickMenuOpen(false);
        navigateTo(quickNav.dataset.quickNav);
      }
    });

    const quickRestock = document.getElementById('quickMenuRestock');
    if (quickRestock) {
      quickRestock.addEventListener('click', () => {
        setQuickMenuOpen(false);
        openRestockModal();
      });
    }

    const quickScan = document.getElementById('quickMenuScan');
    if (quickScan) {
      quickScan.addEventListener('click', () => {
        setQuickMenuOpen(false);
        Scanner.open((code) => {
          navigateTo('inventario');
          document.getElementById('invSearchInput').value = code;
          renderInventory();
          showToast(`Buscando código: ${code}`);
        });
      });
    }

    // Refresh from MySQL when returning to tab
    window.addEventListener('focus', async () => {
      try {
        await Store.refresh();
        renderCurrentView();
      } catch (_) {}
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    initArticleForm();
    initEvents();
    try {
      await Store.init();
      renderDashboard();
    } catch (err) {
      showToast('Error conectando con la base de datos: ' + err.message, 'error');
    }
  });
})();

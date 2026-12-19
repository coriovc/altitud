/* ==========================================================================
   ALTITUD POS — Punto de Venta Logic (ventas.html)
   ========================================================================== */

(function () {
  'use strict';

  const { Store, Scanner, formatCurrency, escapeHtml, showToast } = window.Altitud;

  let cart = [];

  /* ---------- Client Auto-Lookup ---------- */
  function handleCedulaLookup() {
    const cedulaInput = document.getElementById('posCedula');
    const firstInput = document.getElementById('posFirstName');
    const lastInput = document.getElementById('posLastName');
    const badge = document.getElementById('clientLookupBadge');

    const existing = Store.findClientByCedula(cedulaInput.value);
    if (existing) {
      firstInput.value = existing.firstName;
      lastInput.value = existing.lastName;
      badge.style.display = 'inline-flex';
    } else {
      badge.style.display = 'none';
    }
  }

  /* ---------- Catalog Search ---------- */
  function renderCatalogResults() {
    const container = document.getElementById('posCatalogResults');
    const q = (document.getElementById('posSearchInput').value || '').trim().toLowerCase();

    if (!q) {
      container.innerHTML = '';
      return;
    }

    const products = Store.getProducts();
    const filtered = products.filter((p) => {
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.size.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state"><p>No hay prendas que coincidan.</p></div>`;
      return;
    }

    container.innerHTML = filtered
      .map((p) => {
        const out = p.stock <= 0;
        const stockClass = out ? 'out' : p.stock <= 5 ? 'low' : '';
        return `
          <div class="list-item-card" style="padding:10px 12px;">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" class="cart-item-thumb" />
            <div class="list-item-main">
              <div class="list-item-title">${escapeHtml(p.name)}</div>
              <div class="list-item-sub">Talla ${escapeHtml(p.size)} · ${escapeHtml(p.color)} · ${escapeHtml(p.barcode)}</div>
              <div style="display:flex; align-items:center; gap:8px; margin-top:4px;">
                <strong style="font-size:0.9rem;">${formatCurrency(p.price)}</strong>
                <span class="stock-badge ${stockClass}">${out ? 'Agotado' : `Stock: ${p.stock}`}</span>
              </div>
            </div>
            <button type="button" class="btn btn-yellow btn-sm" data-add-product="${escapeHtml(p.id)}" ${out ? 'disabled style="opacity:0.45; cursor:not-allowed;"' : ''}>
              + Agregar
            </button>
          </div>`;
      })
      .join('');
  }

  /* ---------- Cart Operations ---------- */
  function addProductToCart(product) {
    if (!product) {
      showToast('Prenda no encontrada', 'error');
      return;
    }
    if (product.stock <= 0) {
      showToast(`"${product.name}" está agotado`, 'error');
      return;
    }

    const existing = cart.find((item) => item.productId === product.id);
    if (existing) {
      if (existing.qty + 1 > product.stock) {
        showToast(`Stock máximo alcanzado (${product.stock} uds)`, 'error');
        return;
      }
      existing.qty += 1;
    } else {
      cart.push({
        productId: product.id,
        barcode: product.barcode,
        name: product.name,
        size: product.size,
        color: product.color,
        price: Number(product.price) || 0,
        image: product.image,
        qty: 1,
      });
    }

    renderCart();
    showToast(`+1 ${product.name}`);
  }

  function updateCartQty(productId, delta) {
    const idx = cart.findIndex((i) => i.productId === productId);
    if (idx === -1) return;

    const prod = Store.findProductById(productId);
    const maxStock = prod ? prod.stock : 0;
    const nextQty = cart[idx].qty + delta;

    if (nextQty <= 0) {
      cart.splice(idx, 1);
    } else if (nextQty > maxStock) {
      showToast(`Solo hay ${maxStock} unidades disponibles`, 'error');
      return;
    } else {
      cart[idx].qty = nextQty;
    }
    renderCart();
  }

  function removeCartItem(productId) {
    cart = cart.filter((i) => i.productId !== productId);
    renderCart();
  }

  function renderCart() {
    const container = document.getElementById('posCartItems');
    const countBadge = document.getElementById('posCartCountBadge');
    const subtotalEl = document.getElementById('posSubtotal');
    const totalEl = document.getElementById('posTotal');

    const totalUnits = cart.reduce((sum, i) => sum + i.qty, 0);
    const totalAmount = cart.reduce((sum, i) => sum + i.price * i.qty, 0);

    countBadge.textContent = `${totalUnits} ${totalUnits === 1 ? 'ítem' : 'ítems'}`;
    subtotalEl.textContent = formatCurrency(totalAmount);
    totalEl.textContent = formatCurrency(totalAmount);

    if (cart.length === 0) {
      container.innerHTML = `<div class="empty-state"><p>Escanea o selecciona prendas para iniciar la venta.</p></div>`;
      return;
    }

    container.innerHTML = cart
      .map(
        (item) => `
        <div class="cart-item-row">
          <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="cart-item-thumb" />
          <div class="list-item-main">
            <div class="list-item-title">${escapeHtml(item.name)}</div>
            <div class="list-item-sub">Talla ${escapeHtml(item.size)} · ${formatCurrency(item.price)} c/u</div>
            <div style="font-weight:800; font-size:0.86rem; margin-top:3px;">
              Subtotal: ${formatCurrency(item.price * item.qty)}
            </div>
          </div>
          <div style="display:flex; flex-direction:column; align-items:flex-end; gap:6px;">
            <div class="qty-pill">
              <button type="button" data-qty-minus="${escapeHtml(item.productId)}" aria-label="Disminuir">&minus;</button>
              <span>${item.qty}</span>
              <button type="button" data-qty-plus="${escapeHtml(item.productId)}" aria-label="Aumentar">+</button>
            </div>
            <button type="button" data-remove-item="${escapeHtml(item.productId)}" style="font-size:0.74rem; color:var(--accent-danger); font-weight:700;">
              Quitar
            </button>
          </div>
        </div>`
      )
      .join('');
  }

  /* ---------- Complete Sale ---------- */
  async function handleCompleteSale() {
    const cedula = document.getElementById('posCedula').value.trim();
    const firstName = document.getElementById('posFirstName').value.trim();
    const lastName = document.getElementById('posLastName').value.trim();
    const btn = document.getElementById('btnCompleteSale');

    if (!cedula || !firstName || !lastName) {
      showToast('Ingresa cédula, nombre y apellido del cliente', 'error');
      document.getElementById('posCedula').focus();
      return;
    }

    if (cart.length === 0) {
      showToast('Agrega al menos una prenda al carrito', 'error');
      return;
    }

    try {
      btn.disabled = true;
      btn.textContent = 'Registrando...';
      const sale = await Store.completeSale({
        cedula,
        firstName,
        lastName,
        cartItems: cart,
      });

      // Reset POS state
      cart = [];
      document.getElementById('posCedula').value = '';
      document.getElementById('posFirstName').value = '';
      document.getElementById('posLastName').value = '';
      document.getElementById('clientLookupBadge').style.display = 'none';

      renderCart();
      renderCatalogResults();

      document.getElementById('saleSuccessSummary').textContent =
        `Ticket ${sale.id} · Cliente: ${sale.client.firstName} ${sale.client.lastName} · Total: ${formatCurrency(sale.total)}`;
      document.getElementById('saleSuccessModal').classList.add('open');
    } catch (err) {
      showToast(err.message || 'No se pudo completar la venta', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Registrar venta';
    }
  }

  /* ---------- Events ---------- */
  function initEvents() {
    document.getElementById('posCedula').addEventListener('input', handleCedulaLookup);
    document.getElementById('posSearchInput').addEventListener('input', renderCatalogResults);

    document.getElementById('btnPosScanBarcode').addEventListener('click', () => {
      Scanner.open((code) => {
        const prod = Store.findProductByBarcode(code);
        if (!prod) {
          showToast(`Código ${code} no encontrado en inventario`, 'error');
          return;
        }
        addProductToCart(prod);
      });
    });

    document.addEventListener('click', (e) => {
      const addBtn = e.target.closest('[data-add-product]');
      if (addBtn) {
        const prod = Store.findProductById(addBtn.dataset.addProduct);
        addProductToCart(prod);
      }

      const minusBtn = e.target.closest('[data-qty-minus]');
      if (minusBtn) updateCartQty(minusBtn.dataset.qtyMinus, -1);

      const plusBtn = e.target.closest('[data-qty-plus]');
      if (plusBtn) updateCartQty(plusBtn.dataset.qtyPlus, 1);

      const removeBtn = e.target.closest('[data-remove-item]');
      if (removeBtn) removeCartItem(removeBtn.dataset.removeItem);
    });

    document.getElementById('btnCompleteSale').addEventListener('click', handleCompleteSale);

    document.getElementById('btnNewSaleAfterSuccess').addEventListener('click', () => {
      document.getElementById('saleSuccessModal').classList.remove('open');
      document.getElementById('posCedula').focus();
    });

    // Scanner modal controls
    document.getElementById('btnCloseScanner').addEventListener('click', () => Scanner.close());
    document.getElementById('btnScannerManualSubmit').addEventListener('click', () => Scanner.submitManual());
    document.getElementById('btnScannerManualTrigger').addEventListener('click', () => Scanner.submitManual());

    // Live sync when returning to POS tab
    window.addEventListener('focus', async () => {
      try {
        await Store.refresh();
        renderCatalogResults();
      } catch (_) {}
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    initEvents();
    renderCart();
    try {
      await Store.init();
      renderCatalogResults();
    } catch (err) {
      showToast('Error conectando con la base de datos: ' + err.message, 'error');
    }
  });
})();

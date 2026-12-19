/* ==========================================================================
   ALTITUD — Shared Data Store, MySQL API Client & Utilities
   Conecta con api/api.php (MySQL en Laragon o Spaceship Hosting).
   ========================================================================== */

(function (global) {
  'use strict';

  const API_URL = 'api/api.php';

  const state = {
    products: [],
    clients: [],
    sales: [],
    suppliers: [],
    loaded: false,
  };

  async function apiRequest(action, method = 'GET', body = null) {
    const options = {
      method,
      headers: { Accept: 'application/json' },
    };
    if (body !== null) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }

    const res = await fetch(`${API_URL}?action=${encodeURIComponent(action)}`, options);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.ok === false) {
      throw new Error((data && data.error) || `Error HTTP ${res.status}`);
    }
    return data;
  }

  const Store = {
    async init() {
      const data = await apiRequest('bootstrap', 'GET');
      state.products = data.products || [];
      state.clients = data.clients || [];
      state.sales = data.sales || [];
      state.suppliers = data.suppliers || [];
      state.loaded = true;
      return state;
    },

    async refresh() {
      return this.init();
    },

    getProducts() {
      return state.products;
    },

    findProductByBarcode(barcode) {
      const code = String(barcode || '').trim();
      if (!code) return null;
      return state.products.find((p) => p.barcode.trim() === code) || null;
    },

    findProductById(id) {
      return state.products.find((p) => p.id === id) || null;
    },

    async addProduct(productData) {
      const res = await apiRequest('add_product', 'POST', productData);
      if (res.product) {
        state.products.unshift(res.product);
      }
      return res.product;
    },

    async addStock(productId, qtyToAdd, size = '') {
      const qty = parseInt(qtyToAdd, 10);
      if (!qty || qty <= 0) throw new Error('Ingresa una cantidad válida.');
      const res = await apiRequest('add_stock', 'POST', { productId, qty, size });
      if (res.product) {
        const idx = state.products.findIndex((p) => p.id === res.product.id);
        if (idx !== -1) state.products[idx] = res.product;
      }
      return res.product;
    },

    getClients() {
      return state.clients;
    },

    findClientByCedula(cedula) {
      const clean = String(cedula || '').trim().toLowerCase();
      if (!clean) return null;
      return state.clients.find((c) => c.cedula.trim().toLowerCase() === clean) || null;
    },

    getSales() {
      return state.sales;
    },

    async completeSale({ cedula, firstName, lastName, cartItems }) {
      const res = await apiRequest('complete_sale', 'POST', {
        cedula,
        firstName,
        lastName,
        cartItems,
      });
      // Refresh full state so inventory, clients & sales stay 100% in sync with DB
      await this.refresh();
      return res.sale;
    },

    getSuppliers() {
      return state.suppliers;
    },

    async upsertSupplier(supplierData) {
      const res = await apiRequest('upsert_supplier', 'POST', supplierData);
      if (res.supplier) {
        const idx = state.suppliers.findIndex((s) => s.id === res.supplier.id);
        if (idx !== -1) state.suppliers[idx] = res.supplier;
        else state.suppliers.unshift(res.supplier);
      }
      return res.supplier;
    },
  };

  /* ---------- Utilities ---------- */
  function formatCurrency(amount) {
    const num = Number(amount) || 0;
    return '$' + num.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatDateTime(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    return d.toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function compressImageToBase64(file, maxSize = 480, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Archivo de imagen inválido.'));
        img.onload = () => {
          let { width, height } = img;
          if (width > height && width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else if (height >= width && height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function showToast(message, type = 'success') {
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-8px)';
      toast.style.transition = 'all 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 2800);
  }

  /* ---------- Shared Barcode Camera Scanner Controller ---------- */
  const Scanner = {
    instance: null,
    isRunning: false,
    onResultCallback: null,

    async open(onDetected) {
      this.onResultCallback = onDetected;
      const modal = document.getElementById('scannerModal');
      const manualInput = document.getElementById('scannerManualInput');
      const statusEl = document.getElementById('scannerStatusText');
      if (!modal) return;

      if (manualInput) manualInput.value = '';
      if (statusEl) statusEl.textContent = 'Apunta la cámara trasera al código de barras';
      modal.classList.add('open');

      if (typeof Html5Qrcode === 'undefined') {
        if (statusEl) {
          statusEl.textContent = 'Librería de cámara no disponible offline. Usa el campo manual.';
        }
        return;
      }

      try {
        await this.stop();
        this.instance = new Html5Qrcode('qr-reader');
        this.isRunning = true;
        await this.instance.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 250, height: 140 },
          },
          (decodedText) => {
            if (navigator.vibrate) navigator.vibrate(60);
            const cb = this.onResultCallback;
            this.close().then(() => {
              if (cb) cb(decodedText.trim());
            });
          },
          () => {}
        );
      } catch (err) {
        this.isRunning = false;
        if (statusEl) {
          statusEl.textContent = 'Cámara no accesible o sin permiso. Ingresa el código manualmente.';
        }
      }
    },

    async stop() {
      if (this.instance && this.isRunning) {
        try {
          await this.instance.stop();
          this.instance.clear();
        } catch (_) {}
      }
      this.isRunning = false;
      this.instance = null;
    },

    async close() {
      await this.stop();
      const modal = document.getElementById('scannerModal');
      if (modal) modal.classList.remove('open');
    },

    submitManual() {
      const manualInput = document.getElementById('scannerManualInput');
      const code = manualInput ? manualInput.value.trim() : '';
      if (!code) {
        showToast('Ingresa un código de barras válido', 'error');
        return;
      }
      const cb = this.onResultCallback;
      this.close().then(() => {
        if (cb) cb(code);
      });
    },
  };

  /* ---------- Theme (Light / Dark) ---------- */
  const THEME_KEY = 'altitud_theme';

  function getTheme() {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(THEME_KEY, next);
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-label', next === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
      btn.title = next === 'dark' ? 'Modo claro' : 'Modo oscuro';
      const sun = btn.querySelector('.icon-sun');
      const moon = btn.querySelector('.icon-moon');
      if (sun) sun.style.display = next === 'dark' ? 'block' : 'none';
      if (moon) moon.style.display = next === 'dark' ? 'none' : 'block';
    });
  }

  function toggleTheme() {
    applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
  }

  function initTheme() {
    applyTheme(getTheme());
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-theme-toggle]');
      if (btn) toggleTheme();
    });
  }

  if (document.readyState === 'loading') {
    document.documentElement.setAttribute('data-theme', getTheme());
    document.addEventListener('DOMContentLoaded', initTheme);
  } else {
    initTheme();
  }

  global.Altitud = {
    Store,
    Scanner,
    formatCurrency,
    formatDateTime,
    escapeHtml,
    compressImageToBase64,
    showToast,
    toggleTheme,
    applyTheme,
    getTheme,
  };
})(window);

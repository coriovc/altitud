/* ==========================================================================
   ALTITUD — Shared Data Store, Persistence & Utilities (localStorage)
   Used by both index.html and ventas.html for instant synchronization.
   ========================================================================== */

(function (global) {
  'use strict';

  const KEYS = {
    PRODUCTS: 'altitud_products_v1',
    CLIENTS: 'altitud_clients_v1',
    SALES: 'altitud_sales_v1',
    SUPPLIERS: 'altitud_suppliers_v1',
    INIT: 'altitud_initialized_v1',
  };

  /**
   * Generates a crisp minimalist SVG illustration as a Data URI
   * so preloaded garments render reliably offline and online.
   */
  function makeGarmentSvg(bg, shirtColor, accentColor, label) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320">
      <rect width="320" height="320" rx="28" fill="${bg}"/>
      <path d="M96 76 L132 58 Q160 72 188 58 L224 76 L254 118 L226 138 L210 118 L210 254 Q210 264 200 264 L120 264 Q110 264 110 254 L110 118 L94 138 L66 118 Z" fill="${shirtColor}"/>
      <path d="M132 58 Q160 80 188 58" fill="none" stroke="${accentColor}" stroke-width="6" stroke-linecap="round"/>
      <rect x="128" y="138" width="64" height="10" rx="5" fill="${accentColor}" opacity="0.85"/>
      <text x="160" y="294" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#141414" opacity="0.55">${label}</text>
    </svg>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  const SEED_PRODUCTS = [
    {
      id: 'prod-1',
      barcode: '7501001001011',
      name: 'Chaqueta Utility Oversize',
      price: 68.5,
      size: 'M',
      stock: 14,
      color: 'Verde Oliva',
      gender: 'Masculino',
      image: makeGarmentSvg('#EEF1E8', '#3F4A32', '#FBE84E', 'UTILITY M'),
      createdAt: new Date().toISOString(),
    },
    {
      id: 'prod-2',
      barcode: '7501001001028',
      name: 'Blazer Sastre Minimal',
      price: 84.0,
      size: 'S',
      stock: 9,
      color: 'Beige Arena',
      gender: 'Femenino',
      image: makeGarmentSvg('#F5EFE4', '#C8B89E', '#141414', 'BLAZER S'),
      createdAt: new Date().toISOString(),
    },
    {
      id: 'prod-3',
      barcode: '7501001001035',
      name: 'Camisa Lino Relaxed',
      price: 42.0,
      size: 'L',
      stock: 4,
      color: 'Blanco Hueso',
      gender: 'Masculino',
      image: makeGarmentSvg('#F2EFE9', '#FFFFFF', '#141414', 'LINO L'),
      createdAt: new Date().toISOString(),
    },
    {
      id: 'prod-4',
      barcode: '7501001001042',
      name: 'Vestido Midi Ribbed',
      price: 56.0,
      size: 'M',
      stock: 11,
      color: 'Negro Carbón',
      gender: 'Femenino',
      image: makeGarmentSvg('#EFECE6', '#1E1E1E', '#FF944D', 'MIDI M'),
      createdAt: new Date().toISOString(),
    },
    {
      id: 'prod-5',
      barcode: '7501001001059',
      name: 'Sudadera Heavyweight Essential',
      price: 49.5,
      size: 'XL',
      stock: 3,
      color: 'Terracota',
      gender: 'Masculino',
      image: makeGarmentSvg('#FCEEE4', '#D96B38', '#141414', 'HOODIE XL'),
      createdAt: new Date().toISOString(),
    },
  ];

  const SEED_SUPPLIERS = [
    {
      id: 'sup-1',
      company: 'Textiles del Norte S.A.',
      contact: 'Mariana Gómez',
      phone: '+58 412 555 0192',
      category: 'Chaquetas y Sastrería',
      notes: 'Entregas los martes. Pedido mínimo 12 piezas.',
    },
    {
      id: 'sup-2',
      company: 'Atelier Urbano Studio',
      contact: 'Carlos Mendoza',
      phone: '+58 414 555 0834',
      category: 'Básicos, Lino y Punto',
      notes: 'Reposición rápida en 48h.',
    },
  ];

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      console.error('Error reading localStorage key:', key, e);
      return fallback;
    }
  }

  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function ensureSeeded() {
    const initialized = localStorage.getItem(KEYS.INIT);
    const existingProducts = readJSON(KEYS.PRODUCTS, null);
    if (!initialized && (!existingProducts || existingProducts.length === 0)) {
      writeJSON(KEYS.PRODUCTS, SEED_PRODUCTS);
      if (!localStorage.getItem(KEYS.SUPPLIERS)) {
        writeJSON(KEYS.SUPPLIERS, SEED_SUPPLIERS);
      }
      if (!localStorage.getItem(KEYS.CLIENTS)) writeJSON(KEYS.CLIENTS, []);
      if (!localStorage.getItem(KEYS.SALES)) writeJSON(KEYS.SALES, []);
      localStorage.setItem(KEYS.INIT, '1');
    }
  }

  ensureSeeded();

  const Store = {
    KEYS,

    getProducts() {
      return readJSON(KEYS.PRODUCTS, []);
    },

    saveProducts(products) {
      writeJSON(KEYS.PRODUCTS, products);
    },

    findProductByBarcode(barcode) {
      const code = String(barcode || '').trim();
      if (!code) return null;
      return this.getProducts().find((p) => p.barcode.trim() === code) || null;
    },

    findProductById(id) {
      return this.getProducts().find((p) => p.id === id) || null;
    },

    addProduct(productData) {
      const products = this.getProducts();
      const newProduct = {
        id: 'prod-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        barcode: String(productData.barcode).trim(),
        name: String(productData.name).trim(),
        price: Number(productData.price) || 0,
        size: String(productData.size).trim(),
        stock: Math.max(0, parseInt(productData.stock, 10) || 0),
        color: String(productData.color).trim(),
        gender: productData.gender === 'Femenino' ? 'Femenino' : 'Masculino',
        image:
          productData.image ||
          makeGarmentSvg('#F2EFE9', '#141414', '#FBE84E', String(productData.size || 'PRENDA')),
        createdAt: new Date().toISOString(),
      };
      products.unshift(newProduct);
      this.saveProducts(products);
      return newProduct;
    },

    addStock(productId, qtyToAdd) {
      const qty = parseInt(qtyToAdd, 10);
      if (!qty || qty <= 0) return null;
      const products = this.getProducts();
      const idx = products.findIndex((p) => p.id === productId);
      if (idx === -1) return null;
      products[idx].stock = (parseInt(products[idx].stock, 10) || 0) + qty;
      this.saveProducts(products);
      return products[idx];
    },

    getClients() {
      return readJSON(KEYS.CLIENTS, []);
    },

    saveClients(clients) {
      writeJSON(KEYS.CLIENTS, clients);
    },

    findClientByCedula(cedula) {
      const clean = String(cedula || '').trim().toLowerCase();
      if (!clean) return null;
      return this.getClients().find((c) => c.cedula.trim().toLowerCase() === clean) || null;
    },

    getSales() {
      return readJSON(KEYS.SALES, []);
    },

    saveSales(sales) {
      writeJSON(KEYS.SALES, sales);
    },

    /**
     * Completes a POS sale:
     * 1. Validates stock availability
     * 2. Deducts stock from products
     * 3. Upserts client profile and appends purchase history
     * 4. Records chronological sale
     */
    completeSale({ cedula, firstName, lastName, cartItems }) {
      const products = this.getProducts();
      const cleanCedula = String(cedula).trim();
      const cleanFirst = String(firstName).trim();
      const cleanLast = String(lastName).trim();

      if (!cleanCedula || !cleanFirst || !cleanLast) {
        throw new Error('Completa la cédula, nombre y apellido del cliente.');
      }
      if (!cartItems || cartItems.length === 0) {
        throw new Error('El carrito está vacío.');
      }

      // Validate stock first
      for (const item of cartItems) {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) {
          throw new Error(`El producto "${item.name}" ya no existe en el inventario.`);
        }
        if (prod.stock < item.qty) {
          throw new Error(`Stock insuficiente para "${prod.name}". Disponible: ${prod.stock}.`);
        }
      }

      // Deduct stock
      for (const item of cartItems) {
        const prod = products.find((p) => p.id === item.productId);
        prod.stock -= item.qty;
      }
      this.saveProducts(products);

      const total = cartItems.reduce((sum, i) => sum + i.price * i.qty, 0);
      const nowIso = new Date().toISOString();
      const saleId = 'V-' + Date.now().toString().slice(-6);

      // Upsert client
      const clients = this.getClients();
      let client = clients.find((c) => c.cedula.trim().toLowerCase() === cleanCedula.toLowerCase());
      if (!client) {
        client = {
          id: 'cli-' + Date.now(),
          cedula: cleanCedula,
          firstName: cleanFirst,
          lastName: cleanLast,
          createdAt: nowIso,
          purchases: [],
        };
        clients.unshift(client);
      } else {
        client.firstName = cleanFirst;
        client.lastName = cleanLast;
      }

      const purchaseItems = cartItems.map((i) => ({
        productId: i.productId,
        barcode: i.barcode,
        name: i.name,
        size: i.size,
        color: i.color,
        price: i.price,
        qty: i.qty,
        subtotal: i.price * i.qty,
      }));

      client.purchases = client.purchases || [];
      client.purchases.unshift({
        saleId,
        date: nowIso,
        total,
        items: purchaseItems,
      });
      this.saveClients(clients);

      // Save sale record
      const sales = this.getSales();
      const saleRecord = {
        id: saleId,
        date: nowIso,
        client: {
          cedula: cleanCedula,
          firstName: cleanFirst,
          lastName: cleanLast,
        },
        items: purchaseItems,
        total,
      };
      sales.unshift(saleRecord);
      this.saveSales(sales);

      return saleRecord;
    },

    getSuppliers() {
      return readJSON(KEYS.SUPPLIERS, []);
    },

    saveSuppliers(suppliers) {
      writeJSON(KEYS.SUPPLIERS, suppliers);
    },

    upsertSupplier(supplierData) {
      const suppliers = this.getSuppliers();
      if (supplierData.id) {
        const idx = suppliers.findIndex((s) => s.id === supplierData.id);
        if (idx !== -1) {
          suppliers[idx] = { ...suppliers[idx], ...supplierData };
          this.saveSuppliers(suppliers);
          return suppliers[idx];
        }
      }
      const created = {
        id: 'sup-' + Date.now(),
        company: String(supplierData.company).trim(),
        contact: String(supplierData.contact).trim(),
        phone: String(supplierData.phone).trim(),
        category: String(supplierData.category).trim(),
        notes: String(supplierData.notes || '').trim(),
      };
      suppliers.unshift(created);
      this.saveSuppliers(suppliers);
      return created;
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

  /**
   * Compresses an uploaded/captured image File to a lightweight Base64 JPEG
   * so localStorage stays well within quota.
   */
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
    }, 2600);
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

  global.Altitud = {
    Store,
    Scanner,
    formatCurrency,
    formatDateTime,
    escapeHtml,
    compressImageToBase64,
    showToast,
  };
})(window);

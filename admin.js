const DEFAULT_PRODUCTS = [
  { id: "p1", name: "1 Pollo al Carbón", subtitle: "Sazón Criolla Tradicional", price: 500, chickens: 1, image: "pollo-al-carbon.jpeg", active: true, order: 1 },
  { id: "p2", name: "Pollo Grande", subtitle: "Asado Lento al Carbón", price: 600, chickens: 1, image: "hero-pollo.jpeg", active: true, order: 2 },
  { id: "p3", name: "2 Pollos al Carbón", subtitle: "Ideal para Compartir", price: 950, chickens: 2, image: "combo-familiar.jpeg", active: true, order: 3 },
  { id: "p4", name: "3 Pollos al Carbón", subtitle: "Para Toda la Familia", price: 1400, chickens: 3, image: "acompanamientos.jpeg", active: true, order: 4 }
];

let ordersCache = [];
let productsCache = [];
let currentStatusFilter = "Todos";
let unsubscribeOrders = null;
let unsubscribeProducts = null;
let firstOrdersLoad = false;
let hasCheckedInitialSeed = false;
let uploadedImageDataUrl = "";
let toastTimer;

// ================= FIREBASE AUTHENTICATION =================
function initAuth() {
  if (!auth) {
    document.getElementById("loginError").textContent = "Configura Firebase en firebase-config.js";
    return;
  }

  auth.onAuthStateChanged((user) => {
    if (user) {
      document.getElementById("loginOverlay").classList.add("hidden");
      document.getElementById("adminApp").classList.remove("hidden");
      document.getElementById("adminUserEmail").textContent = user.email;
      listenOrdersRealtime();
      listenProductsRealtime();
    } else {
      stopListeners();
      document.getElementById("adminApp").classList.add("hidden");
      document.getElementById("loginOverlay").classList.remove("hidden");
    }
  });
}

async function handleLogin(e) {
  e.preventDefault();
  if (!auth) return;

  const email = document.getElementById("emailInput").value.trim();
  const password = document.getElementById("passwordInput").value;
  const errEl = document.getElementById("loginError");
  const btn = document.getElementById("loginBtn");

  errEl.textContent = "";
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando...';

  try {
    await auth.signInWithEmailAndPassword(email, password);
    document.getElementById("passwordInput").value = "";
  } catch (error) {
    console.error("Error Auth:", error);
    if (error.code === "auth/invalid-credential" || error.code === "auth/wrong-password" || error.code === "auth/user-not-found") {
      errEl.textContent = "Correo o contraseña incorrectos.";
    } else if (error.code === "auth/too-many-requests") {
      errEl.textContent = "Demasiados intentos. Espera un momento.";
    } else {
      errEl.textContent = "No se pudo iniciar sesión: " + error.message;
    }
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Iniciar Sesión';
  }
}

async function logoutAdmin() {
  if (!auth) return;
  stopListeners();
  await auth.signOut();
}

function stopListeners() {
  if (unsubscribeOrders) {
    unsubscribeOrders();
    unsubscribeOrders = null;
  }
  if (unsubscribeProducts) {
    unsubscribeProducts();
    unsubscribeProducts = null;
  }
  firstOrdersLoad = false;
}

// ================= NAVEGACIÓN ENTRE SECCIONES =================
function switchAdminTab(tabName, btn) {
  document.querySelectorAll(".main-nav-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");

  document.querySelectorAll(".admin-tab-panel").forEach(panel => panel.classList.add("hidden"));
  const target = document.getElementById(`panel-${tabName}`);
  if (target) target.classList.remove("hidden");
}

// ================= LISTADO DE PEDIDOS (TIEMPO REAL) =================
function listenOrdersRealtime() {
  if (!db || unsubscribeOrders) return;

  unsubscribeOrders = db
    .collection("pedidos")
    .orderBy("created_at", "desc")
    .onSnapshot(
      (snapshot) => {
        const incoming = [];
        snapshot.forEach(doc => incoming.push({ id: doc.id, ...doc.data() }));

        if (firstOrdersLoad && incoming.length > ordersCache.length) {
          showAdminToast("¡Nuevo pedido recibido!");
        }

        firstOrdersLoad = true;
        ordersCache = incoming;
        renderOrders();
      },
      (error) => {
        console.error("Error leyendo pedidos:", error);
        showAdminToast("Error de permisos o conexión en Firestore");
      }
    );
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text || "";
  return div.innerHTML;
}

function countChickensInOrder(order) {
  return (order.items || []).reduce((sum, item) => {
    const prod = productsCache.find(p => p.id === item.id);
    const unit = Number(item.chickens) || (prod ? Number(prod.chickens) : 1) || 1;
    return sum + unit * (Number(item.qty) || 1);
  }, 0);
}

function updateKPIs(orders) {
  const activeOrders = orders.filter(o => o.status !== "Cancelado");
  const pendingOrders = orders.filter(o => o.status === "Pendiente");
  const inProgressOrders = orders.filter(o => o.status === "En parrilla" || o.status === "En camino");
  const toCookOrders = orders.filter(o => o.status === "Pendiente" || o.status === "En parrilla");

  const chickensToCook = toCookOrders.reduce((acc, o) => acc + countChickensInOrder(o), 0);
  const revenue = activeOrders.reduce((acc, o) => acc + (Number(o.total) || 0), 0);

  document.getElementById("kpiTotalOrders").textContent = orders.length;
  document.getElementById("kpiPendingSub").textContent = `${pendingOrders.length} pendientes`;
  document.getElementById("navPendingBadge").textContent = pendingOrders.length;
  document.getElementById("kpiChickensToCook").textContent = chickensToCook;
  document.getElementById("kpiInProgress").textContent = inProgressOrders.length;
  document.getElementById("kpiTotalRevenue").textContent = `RD$ ${revenue.toLocaleString("es-DO")}`;
}

function setStatusFilter(status, btn) {
  currentStatusFilter = status;
  document.querySelectorAll(".status-tab").forEach(el => el.classList.remove("active"));
  btn.classList.add("active");
  renderOrders();
}

function renderOrders() {
  updateKPIs(ordersCache);

  const search = document.getElementById("searchInput").value.trim().toLowerCase();
  const dateFilter = document.getElementById("dateFilter").value;

  const filtered = ordersCache.filter(order => {
    const matchStatus = currentStatusFilter === "Todos" || order.status === currentStatusFilter;
    const matchDate = dateFilter === "Todos" || order.delivery_date === dateFilter;
    const matchSearch = !search || [
      order.id,
      order.customer_name,
      order.phone,
      order.address,
      order.payment
    ].some(field => (field || "").toLowerCase().includes(search));

    return matchStatus && matchDate && matchSearch;
  });

  const container = document.getElementById("ordersContainer");

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-clipboard-list"></i>
        <h3>No hay pedidos para mostrar</h3>
        <p>Los pedidos hechos desde cualquier celular aparecerán aquí automáticamente.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(order => {
    const statusClass = "pill-" + (order.status || "Pendiente").replace(/\s+/g, "-");
    const dateFormatted = new Date(order.created_at).toLocaleString("es-DO", {
      day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit"
    });

    const cleanPhone = (order.phone || "").replace(/\D/g, "");
    const waNumber = cleanPhone.length === 10 ? "1" + cleanPhone : cleanPhone;
    const waReply = encodeURIComponent(
      `Hola ${order.customer_name}, te escribimos de Pollo al Carbón sobre tu pedido #${order.id}. Estado actual: *${order.status}*.`
    );

    const itemsHtml = (order.items || []).map(item => `
      <li>
        <span><strong>${item.qty}x</strong> ${escapeHtml(item.name)}</span>
        <span>RD$ ${(item.price * item.qty).toLocaleString("es-DO")}</span>
      </li>
    `).join("");

    return `
      <article class="order-card" data-status="${escapeHtml(order.status)}">
        <div class="order-top">
          <div>
            <span class="order-id">#${escapeHtml(order.id)}</span>
            <span class="order-time">${dateFormatted} · ${escapeHtml(order.source || "Web")}</span>
          </div>
          <span class="status-pill ${statusClass}">${escapeHtml(order.status)}</span>
        </div>

        <div class="order-customer">
          <div><i class="fa-solid fa-user"></i> <strong>${escapeHtml(order.customer_name)}</strong></div>
          <div><i class="fa-solid fa-phone"></i> <span>${escapeHtml(order.phone)}</span></div>
          <div><i class="fa-solid fa-calendar-day"></i> <span>${escapeHtml(order.delivery_date)}</span></div>
          <div><i class="fa-solid fa-location-dot"></i> <span>${escapeHtml(order.address)}</span></div>
          <div><i class="fa-solid fa-wallet"></i> <span>${escapeHtml(order.payment || "Efectivo")}</span></div>
        </div>

        <ul class="order-items">${itemsHtml}</ul>

        <div class="order-total">
          <span>Total (${countChickensInOrder(order)} pollos)</span>
          <span>RD$ ${(Number(order.total) || 0).toLocaleString("es-DO")}</span>
        </div>

        <div class="order-actions">
          <select class="status-select" onchange="updateOrderStatus('${order.id}', this.value)">
            ${["Pendiente", "En parrilla", "En camino", "Entregado", "Cancelado"].map(st => `
              <option value="${st}" ${order.status === st ? "selected" : ""}>${st}</option>
            `).join("")}
          </select>

          ${waNumber ? `
            <a href="https://wa.me/${waNumber}?text=${waReply}" target="_blank" rel="noopener" class="btn-wa-mini" title="Escribir por WhatsApp">
              <i class="fa-brands fa-whatsapp"></i>
            </a>
          ` : ""}

          <button type="button" class="btn-icon-danger" onclick="deleteOrder('${order.id}')" title="Eliminar pedido">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      </article>
    `;
  }).join("");
}

async function updateOrderStatus(orderId, newStatus) {
  if (!db) return;
  try {
    await db.collection("pedidos").doc(orderId).update({ status: newStatus });
    showAdminToast(`Pedido #${orderId} → ${newStatus}`);
  } catch (error) {
    console.error(error);
    showAdminToast("No se pudo actualizar el estado");
  }
}

async function deleteOrder(orderId) {
  if (!db) return;
  if (!confirm(`¿Seguro que deseas eliminar el pedido #${orderId}?`)) return;
  try {
    await db.collection("pedidos").doc(orderId).delete();
    showAdminToast(`Pedido #${orderId} eliminado`);
  } catch (error) {
    console.error(error);
    showAdminToast("No se pudo eliminar el pedido");
  }
}

// ================= PRODUCTOS Y CAMBIO DE PRECIOS =================
function listenProductsRealtime() {
  if (!db || unsubscribeProducts) return;

  unsubscribeProducts = db
    .collection("productos")
    .orderBy("order", "asc")
    .onSnapshot(
      async (snapshot) => {
        if (snapshot.empty && !hasCheckedInitialSeed) {
          hasCheckedInitialSeed = true;
          await seedDefaultProducts(false);
          return;
        }
        hasCheckedInitialSeed = true;

        const list = [];
        snapshot.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
        productsCache = list;

        renderPricesList();
        populateManualOrderProducts();
      },
      (error) => {
        console.error("Error leyendo productos:", error);
        showAdminToast("Error cargando productos");
      }
    );
}

async function seedDefaultProducts(showMessage) {
  if (!db) return;
  try {
    const batch = db.batch();
    DEFAULT_PRODUCTS.forEach(prod => {
      const ref = db.collection("productos").doc(prod.id);
      batch.set(ref, prod, { merge: true });
    });
    await batch.commit();
    if (showMessage) showAdminToast("4 pollos base cargados en Firestore");
  } catch (error) {
    console.error("Error cargando productos base:", error);
    showAdminToast("No se pudieron cargar los productos base");
  }
}

function renderPricesList() {
  const container = document.getElementById("pricesContainer");
  if (!container) return;

  if (productsCache.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-tags"></i>
        <h3>No hay productos registrados</h3>
        <p>Agrega uno en la pestaña "Agregar Productos" o pulsa "Cargar 4 Pollos Base".</p>
      </div>
    `;
    return;
  }

  container.innerHTML = productsCache.map(prod => {
    const isActive = prod.active !== false;
    return `
      <div class="price-row ${isActive ? "" : "is-paused"}">
        <div class="price-row-info">
          <img src="${escapeHtml(prod.image || "pollo-al-carbon.jpeg")}" alt="${escapeHtml(prod.name)}" class="price-row-thumb" />
          <div>
            <h4>${escapeHtml(prod.name)} ${isActive ? "" : '<span style="color:#ff6b6b; font-size:12px;">(Oculto)</span>'}</h4>
            <p>${escapeHtml(prod.subtitle || "")} · ${Number(prod.chickens) || 1} pollo(s)</p>
          </div>
        </div>

        <div class="price-row-controls">
          <div class="price-input-wrap">
            <span>RD$</span>
            <input id="price-input-${prod.id}" type="number" min="1" step="1" value="${Number(prod.price) || 0}" />
          </div>

          <button type="button" class="btn-save-price" onclick="updateProductPrice('${prod.id}')">
            <i class="fa-solid fa-check"></i> Guardar Precio
          </button>

          <button type="button" class="btn-outline" onclick="toggleProductActive('${prod.id}', ${isActive})" title="${isActive ? "Ocultar de la tienda" : "Mostrar en la tienda"}">
            <i class="fa-solid ${isActive ? "fa-eye" : "fa-eye-slash"}"></i>
          </button>

          <button type="button" class="btn-icon-danger" onclick="deleteProduct('${prod.id}', '${escapeHtml(prod.name).replace(/'/g, "\\'")}')" title="Eliminar producto">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      </div>
    `;
  }).join("");
}

async function updateProductPrice(productId) {
  if (!db) return;
  const input = document.getElementById(`price-input-${productId}`);
  const newPrice = Number(input.value);

  if (!newPrice || newPrice <= 0) {
    showAdminToast("Ingresa un precio válido mayor a 0");
    return;
  }

  try {
    await db.collection("productos").doc(productId).update({ price: newPrice });
    showAdminToast(`Precio actualizado a RD$ ${newPrice.toLocaleString("es-DO")}`);
  } catch (error) {
    console.error(error);
    showAdminToast("Error al actualizar el precio");
  }
}

async function toggleProductActive(productId, currentActive) {
  if (!db) return;
  try {
    await db.collection("productos").doc(productId).update({ active: !currentActive });
    showAdminToast(!currentActive ? "Producto visible en tienda" : "Producto ocultado de la tienda");
  } catch (error) {
    console.error(error);
    showAdminToast("Error al cambiar visibilidad");
  }
}

async function deleteProduct(productId, productName) {
  if (!db) return;
  if (!confirm(`¿Seguro que deseas eliminar "${productName}" del menú?`)) return;
  try {
    await db.collection("productos").doc(productId).delete();
    showAdminToast("Producto eliminado");
  } catch (error) {
    console.error(error);
    showAdminToast("No se pudo eliminar el producto");
  }
}

// ================= AGREGAR NUEVO PRODUCTO =================
function previewUploadedImage(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (ev) {
    const img = new Image();
    img.onload = function () {
      // Comprime la imagen para que guarde rápido y liviana en Firestore
      const maxWidth = 600;
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      uploadedImageDataUrl = canvas.toDataURL("image/jpeg", 0.78);
      document.getElementById("prodPreviewImg").src = uploadedImageDataUrl;
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function previewUrlImage(val) {
  if (val.trim()) {
    uploadedImageDataUrl = "";
    document.getElementById("prodPreviewImg").src = val.trim();
  }
}

function bindLiveProductPreview() {
  const nameIn = document.getElementById("prodName");
  const subIn = document.getElementById("prodSubtitle");
  const priceIn = document.getElementById("prodPrice");

  if (nameIn) nameIn.addEventListener("input", () => {
    document.getElementById("previewTitle").textContent = nameIn.value.trim() || "Nombre del producto";
  });
  if (subIn) subIn.addEventListener("input", () => {
    document.getElementById("previewSub").textContent = subIn.value.trim() || "Descripción corta";
  });
  if (priceIn) priceIn.addEventListener("input", () => {
    const val = Number(priceIn.value) || 0;
    document.getElementById("previewPrice").textContent = `RD$ ${val.toLocaleString("es-DO")}`;
  });
}

async function handleAddProduct(e) {
  e.preventDefault();
  if (!db) return;

  const name = document.getElementById("prodName").value.trim();
  const subtitle = document.getElementById("prodSubtitle").value.trim();
  const price = Number(document.getElementById("prodPrice").value);
  const chickens = Math.max(1, parseInt(document.getElementById("prodChickens").value, 10) || 1);
  const urlVal = document.getElementById("prodImageUrl").value.trim();
  const finalImage = uploadedImageDataUrl || urlVal || "pollo-al-carbon.jpeg";

  if (!name || !price || price <= 0) {
    showAdminToast("Completa nombre y precio válido");
    return;
  }

  const btn = document.getElementById("saveProductBtn");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...';

  const newId = "prod_" + Date.now();
  const nextOrder = productsCache.length > 0
    ? Math.max(...productsCache.map(p => Number(p.order) || 0)) + 1
    : 1;

  try {
    await db.collection("productos").doc(newId).set({
      id: newId,
      name,
      subtitle,
      price,
      chickens,
      image: finalImage,
      active: true,
      order: nextOrder,
      created_at: new Date().toISOString()
    });

    document.getElementById("addProductForm").reset();
    uploadedImageDataUrl = "";
    document.getElementById("prodPreviewImg").src = "pollo-al-carbon.jpeg";
    document.getElementById("previewTitle").textContent = "Nombre del producto";
    document.getElementById("previewSub").textContent = "Descripción corta";
    document.getElementById("previewPrice").textContent = "RD$ 0";

    showAdminToast(`"${name}" agregado a la tienda`);
  } catch (error) {
    console.error("Error guardando producto:", error);
    showAdminToast("Error al guardar producto");
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Publicar Producto en la Tienda';
  }
}

// ================= PEDIDO MANUAL =================
function populateManualOrderProducts() {
  const select = document.getElementById("mProduct");
  if (!select) return;

  const list = productsCache.length > 0 ? productsCache : DEFAULT_PRODUCTS;
  select.innerHTML = list.map(p => `
    <option value="${p.id}">
      ${escapeHtml(p.name)} (RD$ ${Number(p.price).toLocaleString("es-DO")})
    </option>
  `).join("");
}

function openManualModal() {
  populateManualOrderProducts();
  document.getElementById("manualOrderModal").classList.add("open");
}

function closeManualModal() {
  document.getElementById("manualOrderModal").classList.remove("open");
}

function closeModalBackdrop(e) {
  if (e.target.id === "manualOrderModal") closeManualModal();
}

async function saveManualOrder(e) {
    address: document.getElementById("mAddress").value.trim() || "Santiago de los Caballeros",
  e.preventDefault();
  if (!db) return;

  const selectedId = document.getElementById("mProduct").value;
  const list = productsCache.length > 0 ? productsCache : DEFAULT_PRODUCTS;
  const prod = list.find(p => p.id === selectedId) || list[0];

  const qty = Math.max(1, parseInt(document.getElementById("mQty").value, 10) || 1);
  const price = Number(prod.price);
  const orderId = "PC-" + String(Date.now()).slice(-5);


  const newOrder = {
    id: orderId,
    created_at: new Date().toISOString(),
    customer_name: document.getElementById("mName").value.trim(),
    phone: document.getElementById("mPhone").value.trim(),
    delivery_date: document.getElementById("mDate").value,
    payment: document.getElementById("mPayment").value,
    address: document.getElementById("mAddress").value.trim() || "Santo Domingo",
    items: [{ id: prod.id, name: prod.name, price, qty, chickens: Number(prod.chickens) || 1 }],
    total: price * qty,
    status: "Pendiente",
    source: "Manual"
  };

  try {
    await db.collection("pedidos").doc(orderId).set(newOrder);
    document.getElementById("manualOrderForm").reset();
    closeManualModal();
    showAdminToast(`Pedido manual #${orderId} guardado`);
  } catch (error) {
    console.error("Error guardando pedido manual:", error);
    showAdminToast("Error al guardar pedido");
  }
}

// ================= EXPORTAR CSV =================
function exportCSV() {
  if (ordersCache.length === 0) {
    showAdminToast("No hay pedidos para exportar");
    return;
  }

  const headers = ["Codigo", "Fecha Registro", "Cliente", "Telefono", "Entrega", "Direccion", "Pago", "Detalle", "Pollos", "Total RD$", "Estado"];
  const rows = ordersCache.map(o => {
    const detail = (o.items || []).map(i => `${i.qty}x ${i.name}`).join(" | ");
    return [
      o.id,
      new Date(o.created_at).toLocaleString("es-DO"),
      o.customer_name,
      o.phone,
      o.delivery_date,
      o.address,
      o.payment,
      detail,
      countChickensInOrder(o),
      o.total,
      o.status
    ].map(v => `"${String(v || "").replace(/"/g, '""')}"`).join(",");
  });

  const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `pedidos-pollo-al-carbon-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function showAdminToast(text) {
  const el = document.getElementById("adminToast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

document.addEventListener("DOMContentLoaded", () => {
  bindLiveProductPreview();
  initAuth();
});

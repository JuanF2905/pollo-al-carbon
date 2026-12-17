let cart = [];
let toastTimer;

// ================= CARRITO DE PEDIDOS =================
function addToCart(id, name, price) {
  const existing = cart.find(i => i.id === id);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({ id, name, price, qty: 1 });
  }
  updateCartUI();
  showToast(`"${name}" agregado al pedido`);
}

function changeQty(id, delta) {
  const item = cart.find(i => i.id === id);
  if (!item) return;

  item.qty += delta;
  if (item.qty <= 0) {
    cart = cart.filter(i => i.id !== id);
  }
  updateCartUI();
}

function updateCartUI() {
  const totalQty = cart.reduce((acc, i) => acc + i.qty, 0);
  const totalMoney = cart.reduce((acc, i) => acc + i.price * i.qty, 0);

  document.querySelectorAll(".js-cart-count").forEach(el => {
    el.textContent = totalQty;
  });

  document.getElementById("cartTotalText").textContent = `RD$ ${totalMoney.toLocaleString("es-DO")}`;

  const container = document.getElementById("cartItemsContainer");
  if (cart.length === 0) {
    container.innerHTML = `
      <div class="cart-empty">
        <i class="fa-solid fa-basket-shopping"></i>
        <p>Tu carrito está vacío.<br />Elige tus <strong>Pollos al Carbón</strong> en el menú.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = cart.map(item => `
    <div class="cart-item-row">
      <div>
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-price">RD$ ${(item.price * item.qty).toLocaleString("es-DO")}</div>
      </div>
      <div class="qty-controls">
        <button class="qty-btn" onclick="changeQty('${item.id}', -1)">-</button>
        <span class="qty-count">${item.qty}</span>
        <button class="qty-btn" onclick="changeQty('${item.id}', 1)">+</button>
      </div>
    </div>
  `).join("");
}

const ORDERS_STORAGE_KEY = "pollo_carbon_orders";

function saveOrderToPanel(order) {
  const existing = JSON.parse(localStorage.getItem(ORDERS_STORAGE_KEY) || "[]");
  existing.unshift(order);
  localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(existing));
}

function checkoutWhatsApp() {
  if (cart.length === 0) {
    showToast("Agrega al menos un pollo primero");
    return;
  }

  const nameVal = document.getElementById("orderName").value.trim();
  const phoneVal = document.getElementById("orderPhone").value.trim();
  const dateVal = document.getElementById("orderDate").value;
  const paymentVal = document.getElementById("orderPayment").value;
  const addressVal = document.getElementById("orderAddress").value.trim() || "Santo Domingo (por confirmar)";

  if (!nameVal) {
    showToast("Por favor escribe tu nombre");
    document.getElementById("orderName").focus();
    return;
  }

  if (!phoneVal) {
    showToast("Por favor escribe tu teléfono");
    document.getElementById("orderPhone").focus();
    return;
  }

  const totalMoney = cart.reduce((acc, i) => acc + i.price * i.qty, 0);
  const orderId = "PC-" + String(Date.now()).slice(-5);

  const newOrder = {
    id: orderId,
    createdAt: new Date().toISOString(),
    customerName: nameVal,
    phone: phoneVal,
    date: dateVal,
    payment: paymentVal,
    address: addressVal,
    items: cart.map(i => ({ id: i.id, name: i.name, price: i.price, qty: i.qty })),
    total: totalMoney,
    status: "Pendiente",
    source: "Web"
  };

  // Guardar para que aparezca en admin.html
  saveOrderToPanel(newOrder);

  let msg = `🔥 *NUEVO PEDIDO #${orderId} - POLLO AL CARBÓN* 🎄\n\n`;
  msg += `👤 *Cliente:* ${nameVal}\n`;
  msg += `📞 *Teléfono:* ${phoneVal}\n\n`;
  msg += `🍗 *Detalle:*\n`;
  cart.forEach(i => {
    msg += `• ${i.qty}x ${i.name} — RD$ ${(i.price * i.qty).toLocaleString("es-DO")}\n`;
  });
  msg += `\n💰 *Total estimado:* RD$ ${totalMoney.toLocaleString("es-DO")}`;
  msg += `\n💳 *Pago:* ${paymentVal}`;
  msg += `\n📅 *Fecha:* ${dateVal}`;
  msg += `\n📍 *Dirección:* ${addressVal}`;

  const url = `https://wa.me/18295694764?text=${encodeURIComponent(msg)}`;
  window.open(url, "_blank", "noopener");

  // Limpiar carrito después de enviar
  cart = [];
  updateCartUI();
  document.getElementById("orderName").value = "";
  document.getElementById("orderPhone").value = "";
  document.getElementById("orderAddress").value = "";
  closeCart();
  showToast(`Pedido #${orderId} registrado`);
}


// ================= MODALES Y NAVEGACIÓN =================
function openCart() {
  updateCartUI();
  document.getElementById("cartDrawer").classList.add("open");
}

function closeCart() {
  document.getElementById("cartDrawer").classList.remove("open");
}

function openContactModal() {
  document.getElementById("contactModal").classList.add("open");
}

function openMobileMenu() {
  document.getElementById("mobileDrawer").classList.add("open");
}

function closeMobileMenu() {
  document.getElementById("mobileDrawer").classList.remove("open");
}

function closeModal(id) {
  document.getElementById(id).classList.remove("open");
}

function closeBackdrop(e, id) {
  if (e.target.id === id) {
    document.getElementById(id).classList.remove("open");
  }
}

function setMobileTab(el) {
  document.querySelectorAll(".bottom-nav-item").forEach(btn => btn.classList.remove("active"));
  el.classList.add("active");
}

function showToast(text) {
  const el = document.getElementById("toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2300);
}

// ================= RECORTE AUTOMÁTICO DE FONDO BLANCO DEL LOGO =================
function removeOuterWhiteBackground(imgSrc) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = function () {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      const w = canvas.width;
      const h = canvas.height;
      const visited = new Uint8Array(w * h);

      const isNearWhite = (idx) => {
        return data[idx] > 235 && data[idx + 1] > 235 && data[idx + 2] > 235;
      };

      const stack = [0, w - 1, (h - 1) * w, h * w - 1];
      while (stack.length > 0) {
        const pos = stack.pop();
        if (visited[pos]) continue;
        visited[pos] = 1;

        const idx = pos * 4;
        if (!isNearWhite(idx)) continue;

        data[idx + 3] = 0;

        const x = pos % w;
        const y = (pos - x) / w;

        if (x > 0) stack.push(pos - 1);
        if (x < w - 1) stack.push(pos + 1);
        if (y > 0) stack.push(pos - w);
        if (y < h - 1) stack.push(pos + w);
      }

      ctx.putImageData(imageData, 0, 0);
      const transparentUrl = canvas.toDataURL("image/png");

      document.querySelectorAll(".js-brand-logo").forEach(el => {
        el.src = transparentUrl;
      });
      document.getElementById("dynamic-favicon").href = transparentUrl;
    } catch (err) {
      console.info("Modo local detectado: se muestra el logo original.");
    }
  };
  img.src = imgSrc;
}

// ================= INICIALIZACIÓN =================
document.addEventListener("DOMContentLoaded", () => {
  updateCartUI();
  removeOuterWhiteBackground("Logo de Pollo al Carbón Criollo.png");
});

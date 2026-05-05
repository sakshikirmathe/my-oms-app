const API = "http://localhost:3000";
let orderItems = [];      // { product_id, quantity, name, available, status }
let productsCache = [];   // last fetched products list

// ── Init ─────────────────────────────────────────────
window.onload = () => {
  loadProducts();
  loadOrders();
};

// ── Toast ─────────────────────────────────────────────
function showToast(msg, duration = 3200) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove("show"), duration);
}

// ── Inline order error ────────────────────────────────
function showOrderError(msg) {
  const box = document.getElementById("orderError");
  document.getElementById("orderErrorMsg").textContent = msg;
  box.classList.remove("hidden");
  // re-trigger shake
  box.style.animation = "none";
  box.offsetHeight;
  box.style.animation = "";
  clearTimeout(box._timer);
  box._timer = setTimeout(() => box.classList.add("hidden"), 5000);
}

function hideOrderError() {
  document.getElementById("orderError").classList.add("hidden");
}

// ── Render queue UI ───────────────────────────────────
function renderQueue() {
  const list    = document.getElementById("orderItemsList");
  const countEl = document.getElementById("queueCount");
  const statEl  = document.getElementById("statQueued");

  list.innerHTML = "";

  if (orderItems.length === 0) {
    const li = document.createElement("li");
    li.className = "queue-empty";
    li.textContent = "No items queued yet.";
    list.appendChild(li);
    countEl.textContent = "0 items";
    statEl.textContent = "0";
    return;
  }

  orderItems.forEach((item, idx) => {
    const li = document.createElement("li");

    // Determine state based on stock
    let itemClass = "queue-item";
    let tagClass  = "queue-stock-tag tag-ok";
    let tagText   = `× ${item.quantity}`;
    let subText   = `Product #${item.product_id}`;

    if (item.status === "oos") {
      itemClass += " oos";
      tagClass   = "queue-stock-tag tag-oos";
      tagText    = "Out of stock";
      subText    = `Product #${item.product_id} — 0 available`;
    } else if (item.status === "partial") {
      itemClass += " partial";
      tagClass   = "queue-stock-tag tag-partial";
      tagText    = `× ${item.quantity} (${item.available} avail.)`;
      subText    = `Product #${item.product_id} — only ${item.available} in stock`;
    } else {
      subText = `Product #${item.product_id} — ${item.available} in stock`;
    }

    li.className = itemClass;
    li.innerHTML = `
      <div class="queue-item-info">
        <span class="queue-item-name">${item.name}</span>
        <span class="queue-item-sub">${subText}</span>
      </div>
      <span class="${tagClass}">${tagText}</span>
      <button class="queue-discard" onclick="discardItem(${idx})" title="Remove item">✕</button>
    `;

    list.appendChild(li);
  });

  const validCount = orderItems.filter(i => i.status !== "oos").length;
  countEl.textContent = `${orderItems.length} item${orderItems.length !== 1 ? "s" : ""}`;
  statEl.textContent  = orderItems.length;
}

// ── Discard item from queue ───────────────────────────
function discardItem(idx) {
  const removed = orderItems.splice(idx, 1)[0];
  renderQueue();
  showToast(`Removed "${removed.name}" from queue.`);
}

// ── Add Item to queue (with live stock check) ─────────
async function addItem() {
  const product_id = parseInt(document.getElementById("productId").value.trim());
  const quantity   = parseInt(document.getElementById("quantity").value.trim());

  if (!product_id || isNaN(quantity) || quantity < 1) {
    showOrderError("Enter a valid Product ID and Quantity.");
    return;
  }

  // Check if already queued
  const alreadyIdx = orderItems.findIndex(i => i.product_id === product_id);
  if (alreadyIdx !== -1) {
    showOrderError(`Product #${product_id} is already in the queue. Discard it first to change quantity.`);
    return;
  }

  // Look up from cache first, then fallback fetch
  let product = productsCache.find(p => p.id === product_id);

  if (!product) {
    try {
      const res = await fetch(`${API}/products/${product_id}`);
      if (!res.ok) throw new Error();
      product = await res.json();
      product.price = parseFloat(product.price);
    } catch {
      showOrderError(`Product #${product_id} not found. Check the ID and try again.`);
      return;
    }
  }

  const available = parseInt(product.stock);
  let status = "ok";

  if (available === 0) {
    status = "oos";
  } else if (quantity > available) {
    status = "partial";
  }

  orderItems.push({
    product_id,
    quantity:  status === "oos" ? 0 : Math.min(quantity, available),
    name:      product.name,
    available,
    status
  });

  document.getElementById("productId").value = "";
  document.getElementById("quantity").value  = "";

  renderQueue();
  hideOrderError();

  if (status === "oos") {
    showToast(`⚠ "${product.name}" is out of stock — added to queue with warning.`);
  } else if (status === "partial") {
    showToast(`⚠ Only ${available} of ${quantity} available for "${product.name}". Adjusted.`);
  } else {
    showToast(`✓ "${product.name}" × ${quantity} queued.`);
  }
}

// ── Add Product ───────────────────────────────────────
async function addProduct() {
  const name  = document.getElementById("name").value.trim();
  const price = document.getElementById("price").value.trim();
  const stock = document.getElementById("stock").value.trim();

  if (!name || !price || !stock) {
    showToast("⚠ Fill in all product fields.");
    return;
  }

  try {
    const res = await fetch(`${API}/products`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, price: Number(price), stock: Number(stock) }),
    });

    if (!res.ok) throw new Error();

    document.getElementById("name").value  = "";
    document.getElementById("price").value = "";
    document.getElementById("stock").value = "";

    showToast(`✓ "${name}" added to inventory.`);
    loadProducts();
  } catch {
    showToast("✗ Failed to add product. Is the server running?");
  }
}

// ── Load Products ─────────────────────────────────────
async function loadProducts() {
  try {
    const res  = await fetch(`${API}/products`);
    const data = await res.json();

    productsCache = data.map(p => ({ ...p, price: parseFloat(p.price) }));

    const tbody = document.getElementById("productTableBody");
    tbody.innerHTML = "";

    document.getElementById("statProducts").textContent = data.length;
    document.getElementById("stockBadge").textContent =
      `${data.length} product${data.length !== 1 ? "s" : ""}`;

    const lowCount = data.filter(p => p.stock > 0 && p.stock <= 5).length;
    document.getElementById("statLowStock").textContent = lowCount;

    if (!data.length) {
      tbody.innerHTML = `<tr class="empty-row"><td colspan="5">No products yet. Add one above.</td></tr>`;
      return;
    }

    data.forEach(p => {
      const tr = document.createElement("tr");

      let badge;
      if (p.stock === 0)     badge = `<span class="badge badge-red">Out of stock</span>`;
      else if (p.stock <= 5) badge = `<span class="badge badge-yellow">Low stock</span>`;
      else                   badge = `<span class="badge badge-green">In stock</span>`;

      tr.innerHTML = `
        <td>#${p.id}</td>
        <td>${p.name}</td>
        <td>₹${Number(p.price).toFixed(2)}</td>
        <td>${p.stock}</td>
        <td>${badge}</td>
      `;
      tbody.appendChild(tr);
    });

  } catch {
    document.getElementById("productTableBody").innerHTML =
      `<tr class="empty-row"><td colspan="5">⚠ Could not connect to server.</td></tr>`;
  }
}

// ── Create Order ──────────────────────────────────────
async function createOrder() {
  if (orderItems.length === 0) {
    showOrderError("No items queued. Add at least one product before placing an order.");
    return;
  }

  // Check if any items are out of stock only
  const validItems = orderItems.filter(i => i.status !== "oos");
  const oosItems   = orderItems.filter(i => i.status === "oos");

  if (validItems.length === 0) {
    showOrderError("All queued items are out of stock. Remove them or add different products.");
    return;
  }

  if (oosItems.length > 0) {
    showOrderError(
      `${oosItems.length} item${oosItems.length > 1 ? "s are" : " is"} out of stock and will be skipped. Remove them or proceed with in-stock items only.`
    );
    return;
  }

  try {
    const payload = validItems.map(i => ({
      product_id: i.product_id,
      quantity:   i.quantity
    }));

    const res = await fetch(`${API}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: payload }),
    });

    if (!res.ok) {
      const err = await res.json();
      showOrderError(err.error || "Order failed. Check stock and try again.");
      return;
    }

    orderItems = [];
    renderQueue();
    hideOrderError();

    showToast("✓ Order placed successfully!");
    loadProducts();
    loadOrders();
  } catch {
    showOrderError("Could not reach the server. Is it running?");
  }
}

// ── Load Orders ───────────────────────────────────────
async function loadOrders() {
  try {
    const res  = await fetch(`${API}/orders`);
    const data = await res.json();

    const list = document.getElementById("orderList");
    list.innerHTML = "";

    document.getElementById("statOrders").textContent = data.length;

    if (!data.length) {
      list.innerHTML = `<p class="empty-msg">No orders placed yet.</p>`;
      return;
    }

    [...data].reverse().forEach(order => {
      const div = document.createElement("div");
      div.className = "order-item";

      const itemsHtml = order.items && order.items.length
        ? order.items.map(i =>
            `<p>${i.product_name || `Product #${i.product_id}`} — qty ${i.quantity} @ ₹${Number(i.price).toFixed(2)}</p>`
          ).join("")
        : `<p>No item details available.</p>`;

      div.innerHTML = `
        <div class="order-summary" onclick="toggleOrder(this)">
          <span class="order-id">Order #${order.id}</span>
          <span class="order-total">₹${Number(order.total_amount).toFixed(2)}</span>
          <span class="order-chevron">▾</span>
        </div>
        <div class="order-details">${itemsHtml}</div>
      `;
      list.appendChild(div);
    });

  } catch {
    document.getElementById("orderList").innerHTML =
      `<p class="empty-msg">⚠ Could not load orders.</p>`;
  }
}

// ── Toggle expand ─────────────────────────────────────
function toggleOrder(summaryEl) {
  summaryEl.closest(".order-item").classList.toggle("open");
}
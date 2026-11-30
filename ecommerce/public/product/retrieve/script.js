let allProducts = [];

document.addEventListener("DOMContentLoaded", () => {
  const username = localStorage.getItem("username") || "User";
  document.getElementById("navUsername").textContent = username;

  const token = localStorage.getItem("token");
  if (!token) {
    window.location.href = "/auth/login";
    return;
  }
  // /product/retrieve?id=5 shows one product with its reviews and comments,
  // /product/retrieve on its own shows the list of all products
  const productId = new URLSearchParams(window.location.search).get("id");
  if (productId) {
    loadProduct(productId);
  } else {
    loadProducts();
  }
});

// Reads the comment text from the box under a review (top-level comment) or under a
// comment (reply), sends it to /api/comment/create and shows the database's message.
// parentCommentId is empty for a top-level comment.
async function createComment(reviewId, parentCommentId = "") {
  const box = document.getElementById(`commentText-${reviewId}-${parentCommentId || "top"}`);
  const data = await sendComment("POST", "/api/comment/create", {
    reviewId,
    parentCommentId,
    commentText: box.value,
  });
  await afterCommentChange(reviewId, data);
}

// Sends the comment id to /api/comment/delete and shows the database's message
async function deleteComment(commentId, reviewId) {
  const data = await sendComment("DELETE", "/api/comment/delete", { commentId });
  await afterCommentChange(reviewId, data);
}

async function sendComment(method, url, body) {
  try {
    const res = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${localStorage.getItem("token")}`,
      },
      body: JSON.stringify(body),
    });
    return await res.json();
  } catch (err) {
    return { success: false, message: "Cannot connect to server." };
  }
}

// On success the product is loaded again so the comments show their new state.
// The message is shown under the review either way.
async function afterCommentChange(reviewId, data) {
  if (data.success) {
    await loadProduct(new URLSearchParams(window.location.search).get("id"));
  }
  const el = document.getElementById(`commentMessage-${reviewId}`);
  if (el) {
    el.textContent = data.message;
    el.className = data.success ? "message" : "message error";
  }
}

// ---------- Single product ----------

async function loadProduct(id) {
  document.querySelector(".filter-bar").classList.add("hidden");
  document.querySelector(".stats-bar").classList.add("hidden");
  document.getElementById("productGrid").classList.add("hidden");
  document.querySelector(".page-header h1").textContent = "Retrieve Single Product";
  document.querySelector(".page-header p").textContent = "";
  try {
    const res = await fetch(`/api/product/retrieve/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
    });
    const data = await res.json();
    if (data.success) {
      renderProduct(data.product, data.reviews);
    } else {
      showError(data.message);
    }
  } catch (err) {
    showError("Failed to load the product. Please try again.");
  }
}

// Everything is added with textContent, so text typed by members is never run as HTML
function el(tag, text, style) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (style) node.style.cssText = style;
  return node;
}

function button(text, onClick) {
  const b = el("button", text, "margin-right: 6px;");
  b.addEventListener("click", onClick);
  return b;
}

function renderProduct(p, reviews) {
  const detail = document.getElementById("productDetail");
  detail.replaceChildren();
  detail.classList.remove("hidden");

  const cell = "border: 1px solid #ccc; padding: 6px 10px; text-align: left; vertical-align: top;";
  const table = el("table", undefined, "border-collapse: collapse; width: 100%; background: #fff; margin-bottom: 12px;");
  const headers = ["Name", "Description", "Unit Price", "Country", "Product Type", "Image", "Manufactured On"];
  const headRow = el("tr");
  headers.forEach((h) => headRow.appendChild(el("th", h, cell + " background: #f0f0f0;")));
  const row = el("tr");
  [p.name, p.description || "", `$${parseFloat(p.unitPrice).toFixed(2)}`, p.country || "", p.productType || ""]
    .forEach((v) => row.appendChild(el("td", v, cell)));
  const imgCell = el("td", undefined, cell);
  const img = el("img", undefined, "max-width: 80px;");
  img.alt = "No image";
  img.src = p.imageUrl || "";
  img.addEventListener("error", () => imgCell.replaceChildren(el("span", "No image")));
  imgCell.appendChild(img);
  row.appendChild(imgCell);
  row.appendChild(el("td", p.manufacturedOn ? new Date(p.manufacturedOn).toLocaleString() : "", cell));
  table.append(headRow, row);
  detail.appendChild(table);

  detail.appendChild(button("✍️ Write a Review", () => goToReview(p.id, encodeURIComponent(p.name))));
  detail.appendChild(el("h2", "Reviews For This Product", "margin: 20px 0 10px;"));

  if (reviews.length === 0) {
    detail.appendChild(el("p", "No reviews yet."));
    return;
  }
  reviews.forEach((r) => detail.appendChild(renderReview(r)));
}

function renderReview(r) {
  const box = el("div", undefined, "background: #fff; border: 1px solid #ddd; border-radius: 8px; padding: 12px 16px; margin-bottom: 16px;");
  box.appendChild(el("p", `Member Username: ${r.memberUsername}`, "font-weight: 600;"));
  box.appendChild(el("p", `Rating: ${"⭐".repeat(r.rating)}`));
  box.appendChild(el("p", `Review Text: ${r.reviewText}`));
  box.appendChild(el("p", `Last Updated: ${new Date(r.updatedAt).toLocaleString()}`));

  const comments = el("div", undefined, "border-top: 1px solid #eee; margin-top: 10px; padding-top: 8px;");
  comments.appendChild(el("p", "Comments", "font-weight: 600; margin-bottom: 6px;"));
  const message = el("div");
  message.id = `commentMessage-${r.id}`;
  message.className = "message hidden";
  comments.appendChild(message);

  if (r.comments.length === 0) {
    comments.appendChild(el("p", "No comments yet.", "color: #777;"));
  }
  // get_comments returns them in thread order with a depth, so each one is indented by its depth
  r.comments.forEach((c) => comments.appendChild(renderComment(c, r.id)));

  comments.appendChild(commentForm(r.id, "", "Write a comment"));
  box.appendChild(comments);
  return box;
}

function renderComment(c, reviewId) {
  const item = el("div", undefined, `margin: 6px 0 6px ${c.depth * 28}px; padding-left: 8px; border-left: 3px solid #cfe0ee;`);
  if (c.isDeleted) {
    item.appendChild(el("p", "[deleted]", "color: #888; font-style: italic;"));
    return item;
  }
  const line = el("p");
  line.appendChild(el("strong", `${c.username}: `));
  line.appendChild(el("span", c.commentText));
  line.appendChild(el("small", `  (${new Date(c.createdAt).toLocaleString()})`, "color: #888;"));
  item.appendChild(line);

  const form = commentForm(reviewId, c.commentId, "Write a reply");
  form.classList.add("hidden");
  item.appendChild(button("Reply", () => form.classList.toggle("hidden")));
  // Delete is only shown on the member's own comments. The database still checks this.
  if (String(c.memberId) === localStorage.getItem("memberId")) {
    item.appendChild(button("Delete", () => deleteComment(c.commentId, reviewId)));
  }
  item.appendChild(form);
  return item;
}

function commentForm(reviewId, parentCommentId, placeholder) {
  const form = el("div", undefined, "margin-top: 6px;");
  const text = el("textarea", undefined, "width: 100%; max-width: 500px; display: block; margin-bottom: 4px;");
  text.id = `commentText-${reviewId}-${parentCommentId || "top"}`;
  text.rows = 2;
  text.placeholder = placeholder;
  form.appendChild(text);
  form.appendChild(button(parentCommentId ? "Post Reply" : "Post Comment", () => createComment(reviewId, parentCommentId)));
  return form;
}

function viewProduct(productId) {
  window.location.href = `/product/retrieve/?id=${productId}`;
}

async function loadProducts() {
  const token = localStorage.getItem("token");
  try {
    const res = await fetch("/api/product/retrieve/all", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (data.success) {
      allProducts = data.products;
      renderProducts(allProducts);
    } else {
      showError(data.message);
    }
  } catch (err) {
    showError("Failed to load products. Please try again.");
  }
}

function renderProducts(products) {
  const grid = document.getElementById("productGrid");
  const countEl = document.getElementById("productCount");

  countEl.textContent = `Showing ${products.length} product${products.length !== 1 ? "s" : ""}`;

  if (products.length === 0) {
    grid.innerHTML = `
      <div class="no-results">
        <div class="no-results-icon">🔍</div>
        <h3>No products found</h3>
        <p>Try adjusting your search or filter.</p>
      </div>`;
    return;
  }

  grid.innerHTML = products.map((p) => {
    const stockClass = p.stockQuantity === 0 ? "out" : p.stockQuantity < 20 ? "low" : "";
    const stockLabel = p.stockQuantity === 0 ? "Out of Stock" : `${p.stockQuantity} in stock`;
    return `
      <div class="product-card">
        <div class="product-image-wrapper">
          <div class="product-image-placeholder">🍶</div>
          <span class="product-type-badge">${p.productType || "Bottle"}</span>
        </div>
        <div class="product-body">
          <div class="product-name">${p.name}</div>
          <div class="product-description">${p.description || "No description available."}</div>
          <div class="product-country">🌏 Made in ${p.country || "N/A"}</div>
          <div class="product-meta">
            <span class="product-price">S$${parseFloat(p.unitPrice).toFixed(2)}</span>
            <span class="product-stock ${stockClass}">${stockLabel}</span>
          </div>
          <button class="btn-review" onclick="viewProduct(${p.id})" style="margin-bottom: 6px;">
            💬 View Reviews
          </button>
          <button class="btn-review" onclick="goToReview(${p.id}, '${encodeURIComponent(p.name)}')">
            ✍️ Write a Review
          </button>
        </div>
      </div>`;
  }).join("");
}

function filterProducts() {
  const search = document.getElementById("searchInput").value.toLowerCase();
  const category = document.getElementById("categoryFilter").value;
  const sort = document.getElementById("sortFilter").value;

  let filtered = allProducts.filter((p) => {
    const matchSearch =
      p.name.toLowerCase().includes(search) ||
      (p.description && p.description.toLowerCase().includes(search));
    const matchCategory = !category || p.productType === category;
    return matchSearch && matchCategory;
  });

  if (sort === "price-asc") filtered.sort((a, b) => a.unitPrice - b.unitPrice);
  else if (sort === "price-desc") filtered.sort((a, b) => b.unitPrice - a.unitPrice);
  else if (sort === "name-asc") filtered.sort((a, b) => a.name.localeCompare(b.name));

  renderProducts(filtered);
}

function goToReview(productId, productName) {
  localStorage.setItem("selectedProductId", productId);
  localStorage.setItem("selectedProductName", decodeURIComponent(productName));
  window.location.href = "/review/create";
}

function logout() {
  localStorage.clear();
  window.location.href = "/auth/login";
}

function showError(msg) {
  const el = document.getElementById("message");
  el.textContent = msg;
  el.className = "message error";
}
// The filtering, grouping, sorting and all the totals come from the database function
// get_sale_order_summary. This page only sends the chosen values and shows what comes back.
document.addEventListener("DOMContentLoaded", () => {
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role");

  // Redirect non-admins away (the API also checks this with verifyAdmin)
  if (!token || parseInt(role) !== 1) {
    window.location.href = "/auth/login";
    return;
  }

  const username = localStorage.getItem("username") || "Admin";
  document.getElementById("navUsername").textContent = username;

  // Dates start empty, which means all orders. The seed orders are from Jan to May 2025,
  // so a default of "the last 6 months" would show nothing.
  loadSummary();
});

function formatDate(date) {
  return date.toISOString().split("T")[0];
}

const GROUP_HEADERS = {
  product: "Product",
  product_type: "Product Category",
  member: "Customer",
  age_group: "Age Group",
  gender: "Gender",
  status: "Order Status",
  none: "All Orders",
};

function readFilters() {
  return {
    startDate: document.getElementById("startDate").value,
    endDate: document.getElementById("endDate").value,
    productType: document.getElementById("productCategory").value,
    gender: document.getElementById("genderFilter").value,
    status: document.getElementById("statusFilter").value,
    ageGroup: document.getElementById("ageGroup").value,
    groupBy: document.getElementById("groupBy").value,
    sortBy: document.getElementById("sortBy").value,
  };
}

async function fetchSummary(filters) {
  const params = new URLSearchParams(filters);
  const res = await fetch(`/api/admin/dashboard/salesOrderSummary?${params.toString()}`, {
    headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
  });
  return res.json();
}

// Reads the filters, asks the function for the grouped rows, and asks it again with
// group by "none" for the totals in the stat cards
async function loadSummary() {
  const msgEl = document.getElementById("message");
  msgEl.className = "message hidden";
  const filters = readFilters();
  document.getElementById("groupHeader").textContent = GROUP_HEADERS[filters.groupBy] || "Group";

  try {
    const [grouped, totals] = await Promise.all([
      fetchSummary(filters),
      fetchSummary({ ...filters, groupBy: "none" }),
    ]);
    if (!grouped.success || !totals.success) {
      // The database's own message, eg "Start date cannot be after end date."
      showMessage(msgEl, grouped.message || totals.message, "error");
      clearTable();
      return;
    }
    renderTable(grouped.data);
    updateStatCards(totals.data[0]);
  } catch (err) {
    showMessage(msgEl, "Server error. Please try again.", "error");
    clearTable();
  }
}

// Counts and money come back as text (eg "2653.80") so nothing is rounded on the way
function money(value) {
  return `S$${Number(value).toFixed(2)}`;
}

function shortDate(value) {
  return value
    ? new Date(value).toLocaleDateString("en-SG", { day: "2-digit", month: "short", year: "numeric" })
    : "–";
}

// One table row per group. Cells are filled with textContent so no data is run as HTML.
function renderTable(rows) {
  const tbody = document.getElementById("summaryTableBody");
  const countEl = document.getElementById("resultCount");
  countEl.textContent = `${rows.length} row${rows.length !== 1 ? "s" : ""} found`;
  tbody.replaceChildren();

  if (rows.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="table-placeholder">
          <div class="placeholder-content">
            <div class="placeholder-icon">🔍</div>
            <p>No records match your filter criteria.</p>
          </div>
        </td>
      </tr>`;
    return;
  }

  rows.forEach((row) => {
    const tr = document.createElement("tr");
    [
      row.groupLabel,
      row.orderCount,
      row.customerCount,
      row.totalQuantity,
      money(row.totalRevenue),
      money(row.averageOrderValue),
      shortDate(row.latestOrderDate),
    ].forEach((value, i) => {
      const td = document.createElement("td");
      if (i === 0 || i === 4) {
        const strong = document.createElement("strong");
        strong.textContent = value;
        td.appendChild(strong);
      } else {
        td.textContent = value;
      }
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
}

// The totals are the "All orders" row from the function (group by none), not added up here
function updateStatCards(total) {
  document.getElementById("statTotalOrders").textContent = total ? total.orderCount : 0;
  document.getElementById("statTotalRevenue").textContent = money(total ? total.totalRevenue : 0);
  document.getElementById("statTotalCustomers").textContent = total ? total.customerCount : 0;
  document.getElementById("statAvgOrder").textContent = money(total ? total.averageOrderValue : 0);
}

function clearTable() {
  const tbody = document.getElementById("summaryTableBody");
  const countEl = document.getElementById("resultCount");
  countEl.textContent = "No data loaded";
  tbody.innerHTML = `
    <tr>
      <td colspan="7" class="table-placeholder">
        <div class="placeholder-content">
          <div class="placeholder-icon">📊</div>
          <p>Use the filters above and click <strong>Search</strong> to load data.</p>
        </div>
      </td>
    </tr>`;

  // Reset stat cards
  ["statTotalOrders", "statTotalRevenue", "statTotalCustomers", "statAvgOrder"]
    .forEach((id) => {
      document.getElementById(id).textContent = "–";
    });
}

function resetFilters() {
  document.getElementById("startDate").value = "";
  document.getElementById("endDate").value = "";
  document.getElementById("productCategory").value = "";
  document.getElementById("sortBy").value = "total_revenue";
  document.getElementById("genderFilter").value = "";
  document.getElementById("statusFilter").value = "";
  document.getElementById("ageGroup").value = "";
  document.getElementById("groupBy").value = "product";

  clearTable();
  document.getElementById("message").className = "message hidden";
}

// Downloads the results table as a CSV file
function exportCSV() {
  const rows = document.querySelectorAll("#summaryTable tr");
  if (rows.length <= 1 || document.querySelector("#summaryTableBody .table-placeholder")) {
    showMessage(document.getElementById("message"), "No data to export. Please search first.", "error");
    return;
  }
  const csv = [...rows].map((row) =>
    [...row.querySelectorAll("th, td")]
      .map((cell) => `"${cell.textContent.trim().replace(/"/g, '""')}"`)
      .join(",")
  ).join("\r\n");

  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "sales_order_summary.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

function showMessage(el, msg, type) {
  el.textContent = msg;
  el.className = `message ${type}`;
}

function logout() {
  localStorage.clear();
  window.location.href = "/auth/login";
}

/* ==========================================================================
   app.js - Tablemate Frontend with Admin, Restaurant Partner & Customer Portals
   ========================================================================== */

(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const state = {
    step: "discover",
    currentUser: AuthStore.getUser(),
    location: { ...CONFIG.DEFAULT_LOCATION },
    locationSource: "default",
    restaurants: [],
    restaurant: null,
    tables: [],
    selectedTable: null,
    arrivalTime: "",
    menu: [],
    cart: new Map(),
    loading: false,

    // Admin & Partner Portal View States
    adminTab: "overview",
    partnerTab: "bookings",
    partnerActiveRestId: null, // allows admin to view any restaurant in partner portal
    customerBookings: [],
    cachedAdminData: {},
    cachedPartnerData: {},
  };

  const app = $("#app");
  const banner = $("#banner");
  const dialog = $("#dialog");
  const dialogBody = $("#dialogBody");
  const navAuth = $("#navAuth");
  const mainNav = $("#mainNav");

  if (!app) {
    console.error("Tablemate: #app element was not found.");
    return;
  }

  $("#appName").textContent = CONFIG.APP_NAME;
  document.title = `${CONFIG.APP_NAME} — Book a table and pre-order`;

  // ==========================================================================
  // HELPERS
  // ==========================================================================

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function money(value) {
    return `${CONFIG.CURRENCY}${Number(value || 0).toFixed(2)}`;
  }

  function formatDateTimeForApi(value) {
    return value ? value.replace("T", " ") : "";
  }

  function nextHalfHour() {
    const d = new Date();
    d.setSeconds(0, 0);
    const mins = d.getMinutes();
    if (mins < 30) {
      d.setMinutes(30, 0, 0);
    } else {
      d.setHours(d.getHours() + 1, 0, 0, 0);
    }
    return d;
  }

  function localDateTimeValue(date) {
    const pad = n => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function formatDisplayDateTime(value) {
    if (!value) return "";
    const [datePart, timePart] = value.split("T");
    if (!datePart || !timePart) return value;
    const [y, m, d] = datePart.split("-").map(Number);
    const [hh, mm] = timePart.split(":").map(Number);
    const date = new Date(y, m - 1, d, hh, mm);
    return date.toLocaleString([], {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function validateSlot(value) {
    if (!value) return "Please choose an arrival time.";
    const [datePart, timePart] = value.split("T");
    if (!timePart) return "Please choose an arrival time.";
    const [hh, mm] = timePart.split(":").map(Number);
    if (mm !== 0 && mm !== 30) {
      return "Please pick a time on the hour or half-hour (e.g., 18:00 or 18:30).";
    }
    const mins = hh * 60 + mm;
    const parseSlot = s => {
      const [h, m] = (s || "").split(":").map(Number);
      return h * 60 + (m || 0);
    };
    const startMins = parseSlot(CONFIG.SLOT_START || "11:00");
    const endMins = parseSlot(CONFIG.SLOT_END || "22:30");
    if (mins < startMins || mins > endMins) {
      return `Reservations are only accepted between ${CONFIG.SLOT_START} and ${CONFIG.SLOT_END}.`;
    }
    const [y, m, d] = datePart.split("-").map(Number);
    const chosen = new Date(y, m - 1, d, hh, mm);
    if (chosen < new Date()) {
      return "Arrival time must be in the future.";
    }
    return null;
  }

  function showBanner(message, type = "info") {
    if (!banner) return;
    banner.innerHTML = `
      <div class="banner ${type}">
        <span>${esc(message)}</span>
        <button type="button" aria-label="Dismiss" data-action="dismiss-banner">×</button>
      </div>
    `;
  }

  function clearBanner() {
    if (banner) banner.innerHTML = "";
  }

  function showError(error) {
    showBanner(error?.message || "Something went wrong.", "error");
  }

  function setLoading(button, loading, text = "Working...") {
    if (!button) return;
    if (loading) {
      button.dataset.originalText = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<span class="spinner" aria-hidden="true"></span> ${text}`;
    } else {
      button.disabled = false;
      button.innerHTML = button.dataset.originalText || button.innerHTML;
      delete button.dataset.originalText;
    }
  }

  function closeDialog() {
    if (typeof dialog.close === "function") {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  }

  function openDialog(html) {
    dialogBody.innerHTML = html;
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }

  // ==========================================================================
  // TOP NAVIGATION & AUTH STATE BAR
  // ==========================================================================

  function renderNavAuth() {
    const user = state.currentUser;

    // 1. Update main nav links
    if (mainNav) {
      let navHtml = `<a href="#discover" data-nav="discover">Find a table</a>`;

      if (!user) {
        navHtml += `<a href="#partner" data-nav="partner">For restaurants</a>`;
      } else if (user.role === "customer") {
        navHtml += `<a href="#my-bookings" data-nav="my-bookings">My Bookings</a>`;
      } else if (user.role === "restaurant") {
        navHtml += `<a href="#dashboard" data-nav="dashboard">Restaurant Dashboard</a>`;
      } else if (user.role === "admin") {
        navHtml += `<a href="#admin" data-nav="admin">Admin Portal</a>`;
        navHtml += `<a href="#dashboard" data-nav="dashboard">Restaurant Dashboard</a>`;
      }

      mainNav.innerHTML = navHtml;
    }

    // 2. Update user / login pill in navAuth
    if (navAuth) {
      if (!user) {
        navAuth.innerHTML = `
          <button class="btn ghost btn-sm" type="button" data-action="open-auth">
            Sign In / Register
          </button>
        `;
      } else {
        const roleBadgeClass =
          user.role === "admin"
            ? "badge-admin"
            : user.role === "restaurant"
            ? "badge-rest"
            : "badge-user";

        const displayName =
          user.role === "restaurant" && user.restaurant_name
            ? user.restaurant_name
            : user.name;

        navAuth.innerHTML = `
          <span class="user-pill" title="${esc(user.email)}">
            <span class="badge ${roleBadgeClass}">${esc(user.role)}</span>
            <span>${esc(displayName)}</span>
          </span>
          <button class="btn ghost btn-sm" type="button" data-action="logout" title="Sign out">
            Sign out
          </button>
        `;
      }
    }
  }

  // Check current session validity in background
  async function checkAuthSession() {
    if (AuthStore.isAuthenticated()) {
      try {
        const user = await Api.me();
        state.currentUser = user;
        renderNavAuth();
      } catch (_) {
        AuthStore.clear();
        state.currentUser = null;
        renderNavAuth();
      }
    }
  }

  // ==========================================================================
  // AUTH MODAL DIALOG (Login, Customer Register, Partner Register, Quick Demo)
  // ==========================================================================

  function openAuthDialog(defaultTab = "login") {
    dialogBody.innerHTML = `
      <div class="modal-inner" style="max-height: 85vh; overflow-y: auto; text-align: left;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
          <h2 style="margin: 0; font-size: 1.4rem;">Tablemate Account</h2>
          <button type="button" class="btn ghost btn-sm" data-action="close-dialog" style="padding: .2rem .5rem; line-height: 1;">✕</button>
        </div>

        <!-- Quick 1-Click Demo Accounts Bar -->
        <div class="demo-accounts">
          <p>Quick Demo 1-Click Login:</p>
          <div class="demo-pills">
            <button type="button" class="demo-btn" data-action="demo-login" data-email="admin@tablemate.com" data-pass="admin123">
              👑 Demo Admin
            </button>
            <button type="button" class="demo-btn" data-action="demo-login" data-email="vidyarthi@tablemate.com" data-pass="partner123">
              🥞 Vidyarthi Bhavan (Basavanagudi)
            </button>
            <button type="button" class="demo-btn" data-action="demo-login" data-email="brahmins@tablemate.com" data-pass="partner123">
              ☕ Brahmin's Coffee Bar (Basavanagudi)
            </button>
            <button type="button" class="demo-btn" data-action="demo-login" data-email="mtr@tablemate.com" data-pass="partner123">
              🍛 MTR (Lalbagh Rd)
            </button>
            <button type="button" class="demo-btn" data-action="demo-login" data-email="aadesh@tablemate.com" data-pass="user123">
              👤 Demo Customer (Aadesh)
            </button>
          </div>
        </div>

        <!-- Auth Tabs -->
        <div class="tab-bar" style="margin: 0.75rem 0 1.25rem;">
          <button type="button" class="tab-btn ${defaultTab === 'login' ? 'active' : ''}" data-action="auth-tab" data-tab="login">
            Sign In
          </button>
          <button type="button" class="tab-btn ${defaultTab === 'register_user' ? 'active' : ''}" data-action="auth-tab" data-tab="register_user">
            Customer Sign Up
          </button>
          <button type="button" class="tab-btn ${defaultTab === 'register_rest' ? 'active' : ''}" data-action="auth-tab" data-tab="register_rest">
            Restaurant Sign Up
          </button>
        </div>

        <!-- Tab 1: Sign In Form -->
        <form id="loginForm" style="${defaultTab === 'login' ? '' : 'display:none;'}">
          <div class="field">
            <label for="loginEmail">Email address</label>
            <input id="loginEmail" name="email" type="email" required placeholder="name@example.com" autocomplete="username">
          </div>
          <div class="field">
            <label for="loginPass">Password</label>
            <input id="loginPass" name="password" type="password" required placeholder="••••••••" autocomplete="current-password">
          </div>
          <p class="error-text" id="loginError" aria-live="polite"></p>
          <button class="btn primary block" type="submit">Sign In</button>
        </form>

        <!-- Tab 2: Customer Sign Up Form -->
        <form id="customerRegisterForm" style="${defaultTab === 'register_user' ? '' : 'display:none;'}">
          <div class="field">
            <label for="custName">Full Name</label>
            <input id="custName" name="name" required placeholder="e.g. Aadesh">
          </div>
          <div class="field">
            <label for="custEmail">Email address</label>
            <input id="custEmail" name="email" type="email" required placeholder="aadesh@example.com">
          </div>
          <div class="field">
            <label for="custPhone">Phone number (optional)</label>
            <input id="custPhone" name="phone" placeholder="+91 98765 43210">
          </div>
          <div class="field">
            <label for="custPass">Password (min 6 characters)</label>
            <input id="custPass" name="password" type="password" required minlength="6" placeholder="••••••••">
          </div>
          <p class="error-text" id="custRegError" aria-live="polite"></p>
          <button class="btn primary block" type="submit">Create Customer Account</button>
        </form>

        <!-- Tab 3: Restaurant Partner Sign Up Form -->
        <form id="partnerRegisterForm" style="${defaultTab === 'register_rest' ? '' : 'display:none;'}">
          <h3 style="font-size: 1rem; margin: 0 0 .75rem; color: var(--muted);">Owner Details</h3>
          <div class="field">
            <label for="restOwnerName">Your Name</label>
            <input id="restOwnerName" name="name" required placeholder="e.g. Adamya">
          </div>
          <div class="field">
            <label for="restOwnerEmail">Email address</label>
            <input id="restOwnerEmail" name="email" type="email" required placeholder="adamya@udupibhavan.com">
          </div>
          <div class="field">
            <label for="restOwnerPass">Password (min 6 characters)</label>
            <input id="restOwnerPass" name="password" type="password" required minlength="6" placeholder="••••••••">
          </div>

          <h3 style="font-size: 1rem; margin: 1rem 0 .75rem; color: var(--muted);">Restaurant Information</h3>
          <div class="field">
            <label for="regRestName">Restaurant Name</label>
            <input id="regRestName" name="restaurantName" required placeholder="e.g. Sri Krishna Udupi Bhavan">
          </div>
          <div class="field">
            <label for="regRestAddress">Address</label>
            <input id="regRestAddress" name="address" required placeholder="e.g. DVG Road, Basavanagudi, Bengaluru">
          </div>
          <div class="two">
            <div class="field">
              <label for="regRestOpen">Opening Time</label>
              <input id="regRestOpen" name="openingTime" type="time" value="07:00">
            </div>
            <div class="field">
              <label for="regRestClose">Closing Time</label>
              <input id="regRestClose" name="closingTime" type="time" value="23:00">
            </div>
          </div>
          <p class="error-text" id="partnerRegError" aria-live="polite"></p>
          <button class="btn primary block" type="submit">Register Restaurant & Sign Up</button>
        </form>
      </div>
    `;

    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }

  // ==========================================================================
  // STEPPER & PAGE HEADS
  // ==========================================================================

  function stepper() {
    const steps = [
      ["discover", "1", "Find a table"],
      ["tables", "2", "Choose table"],
      ["menu", "3", "Pre-order"],
      ["confirm", "4", "Confirm"],
    ];
    const currentIndex = steps.findIndex(s => s[0] === state.step);

    return `
      <ol class="stepper">
        ${steps.map(([key, n, label], index) => {
          const cls = index === currentIndex ? "current" : index < currentIndex ? "done" : "";
          const clickable = index < currentIndex && key !== "confirm";
          return `
            <li class="${cls}">
              ${clickable
                ? `<a href="#${key}" data-step="${key}"><span class="sn">${n}</span><span class="sl">${esc(label)}</span></a>`
                : `<span><span class="sn">${n}</span><span class="sl">${esc(label)}</span></span>`
              }
            </li>
          `;
        }).join("")}
      </ol>
    `;
  }

  function pageHead(title, subtitle = "", backStep = "discover") {
    return `
      <div class="page-head">
        <a class="back" href="#${backStep}" data-step="${backStep}">← Back</a>
        <h1>${esc(title)}</h1>
        ${subtitle ? `<p class="addr">${esc(subtitle)}</p>` : ""}
        ${stepper()}
      </div>
    `;
  }

  // ==========================================================================
  // DISCOVER STEP (Find a table & nearby restaurants)
  // ==========================================================================

  function restaurantCard(r) {
    const image = r.image_url
      ? `<img class="rest-img" src="${esc(r.image_url)}" alt="${esc(r.name)}" loading="lazy">`
      : `<div class="rest-img ph" aria-hidden="true">${esc((r.name || "?").slice(0, 1))}</div>`;

    return `
      <article class="rest">
        <div class="rest-media">
          ${image}
          <span class="dist">${Number(r.distanceKm || 0).toFixed(2)} km</span>
        </div>
        <div class="rest-body">
          <h3>${esc(r.name)}</h3>
          <p class="addr">${esc(r.address)}</p>
          <div style="font-size: .85rem; color: var(--muted); margin-bottom: .6rem;">
            Hours: ${esc(r.opening_time || "09:00")} – ${esc(r.closing_time || "22:00")}
          </div>
          <button class="btn primary" type="button" data-action="choose-restaurant" data-id="${esc(r.id)}">
            Select table & pre-order →
          </button>
        </div>
      </article>
    `;
  }

  async function loadRestaurants() {
    state.loading = true;
    renderDiscover();

    try {
      const list = await Api.nearby(state.location.lat, state.location.lng);
      state.restaurants = Array.isArray(list) ? list : [];
      clearBanner();
    } catch (error) {
      state.restaurants = [];
      showError(error);
    } finally {
      state.loading = false;
      renderDiscover();
    }
  }

  function renderDiscover() {
    state.step = "discover";

    app.innerHTML = `
      <section class="hero">
        <h1>Book a table. Pre-order food. Skip the wait.</h1>
        <p>Pick your arrival time, choose your favorite table directly on a visual floorplan, and place your pre-order with a 20% deposit.</p>
      </section>

      <div class="locbar">
        <div class="loc-info">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
            <circle cx="12" cy="10" r="3"></circle>
          </svg>
          <div>
            <strong>Showing restaurants near you</strong>
            <span>${Number(state.location.lat).toFixed(4)}, ${Number(state.location.lng).toFixed(4)} (${esc(state.locationSource)})</span>
          </div>
        </div>
        <div class="loc-actions">
          <button class="btn ghost" type="button" data-action="use-location">Use my GPS</button>
          <button class="btn ghost" type="button" data-action="refresh">Refresh</button>
        </div>
      </div>

      <div class="rest-grid">
        ${state.loading
          ? `<div class="sk"></div><div class="sk"></div><div class="sk"></div>`
          : state.restaurants.length
          ? state.restaurants.map(restaurantCard).join("")
          : `
            <div class="empty">
              <h3>No restaurants found nearby</h3>
              <p>Check that the backend is running and that restaurants exist in MySQL.</p>
              <div class="row">
                <button class="btn primary" type="button" data-action="refresh">Try again</button>
              </div>
            </div>
          `
        }
      </div>
    `;
  }

  // ==========================================================================
  // TABLE SELECTION STEP (Visual Floorplan)
  // ==========================================================================

  function chooseRestaurant(id) {
    const match = state.restaurants.find(r => Number(r.id) === Number(id));
    if (!match) return;
    state.restaurant = match;
    state.selectedTable = null;
    state.cart.clear();
    state.arrivalTime = localDateTimeValue(nextHalfHour());
    location.hash = "#tables";
  }

  function tableButton(t) {
    const booked = String(t.status).toUpperCase() === "BOOKED";
    const selected = state.selectedTable && Number(state.selectedTable.id) === Number(t.id);
    const cap = Number(t.capacity) || 2;

    const rawNum = String(t.table_number || "");
    const tableLabel = rawNum.startsWith("T") ? rawNum : `T${rawNum}`;

    let w = 80, h = 80, radius = "50%";
    if (cap > 2 && cap <= 4) {
      w = 110; h = 90; radius = "14px";
    } else if (cap > 4) {
      w = 140; h = 100; radius = "18px";
    }

    const posX = Number(t.pos_x) || 50;
    const posY = Number(t.pos_y) || 50;

    const style = `left:${posX}%; top:${posY}%; width:${w}px; height:${h}px; border-radius:${radius}; position:absolute; transform:translate(-50%, -50%); display:flex; flex-direction:column; align-items:center; justify-content:center; box-sizing:border-box;`;

    return `
      <button type="button" class="tbl ${booked ? "booked" : selected ? "sel" : "avail"}"
        style="${style}"
        ${booked ? "disabled" : ""}
        data-action="select-table" data-id="${esc(t.id)}"
        title="${booked ? "Booked" : `Table ${tableLabel}, ${t.capacity} seats`}">
        <span class="tn">${esc(tableLabel)}</span>
        <small>${esc(t.capacity)} seats</small>
      </button>
    `;
  }

  async function loadTables() {
    if (!state.restaurant || !state.arrivalTime) {
      state.tables = [];
      state.selectedTable = null;
      renderTables();
      return;
    }
    state.loading = true;
    state.selectedTable = null;
    renderTables();

    try {
      const rows = await Api.tables(state.restaurant.id, formatDateTimeForApi(state.arrivalTime));
      state.tables = Array.isArray(rows) ? rows : [];
      clearBanner();
    } catch (error) {
      state.tables = [];
      showError(error);
    } finally {
      state.loading = false;
      renderTables();
    }
  }

  function renderTables() {
    state.step = "tables";
    const r = state.restaurant;
    const selected = state.selectedTable;

    const floorEl = $("#floor");
    if (floorEl) {
      floorEl.innerHTML = state.loading
        ? `<p class="floor-msg">Checking table availability...</p>`
        : state.tables.length
        ? state.tables.map(tableButton).join("")
        : `<p class="floor-msg">Choose an arrival time to see available tables.</p>`;

      const selbarEl = $(".selbar");
      if (selbarEl) {
        selbarEl.innerHTML = `
          <p>
            ${selected
              ? `<strong>Table ${esc(selected.table_number)}</strong> <span class="sub">Seats ${esc(selected.capacity)} people</span>`
              : `Select an available table to continue.`
            }
          </p>
          <button class="btn primary" type="button" data-action="continue-menu" ${selected ? "" : "disabled"}>
            Continue to menu →
          </button>
        `;
      }
      return;
    }

    app.innerHTML = `
      ${pageHead(r?.name || "Choose a table", `${r?.address || ""} — ${formatDisplayDateTime(state.arrivalTime)}`, "discover")}
      <section class="panel">
        <div class="controls">
          <div class="field">
            <label for="arrivalTime">Arrival time</label>
            <input id="arrivalTime" type="datetime-local" value="${esc(state.arrivalTime)}" step="1800">
            <span class="hint">Choose a 30-minute slot.</span>
          </div>
          <div class="field">
            <label>Restaurant</label>
            <input type="text" value="${esc(r?.name || "")}" readonly>
            <span class="hint">Operating hours: ${esc(r?.opening_time || "09:00")} – ${esc(r?.closing_time || "22:00")}</span>
          </div>
        </div>
        <div class="legend">
          <span><i class="sw avail"></i> Available</span>
          <span><i class="sw booked"></i> Booked</span>
          <span><i class="sw sel"></i> Selected</span>
        </div>
        <div class="floor" id="floor">
          ${state.loading
            ? `<p class="floor-msg">Checking table availability...</p>`
            : state.tables.length
            ? state.tables.map(tableButton).join("")
            : `<p class="floor-msg">Choose an arrival time to see available tables.</p>`
          }
        </div>
      </section>
      <div class="selbar">
        <p>
          ${selected
            ? `<strong>Table ${esc(selected.table_number)}</strong> <span class="sub">Seats ${esc(selected.capacity)} people</span>`
            : `Select an available table to continue.`
          }
        </p>
        <button class="btn primary" type="button" data-action="continue-menu" ${selected ? "" : "disabled"}>
          Continue to menu →
        </button>
      </div>
    `;
  }

  // ==========================================================================
  // MENU & PRE-ORDER STEP
  // ==========================================================================

  async function openMenu() {
    if (!state.selectedTable) return;
    state.loading = true;
    location.hash = "#menu";

    try {
      const list = await Api.menu(state.restaurant.id);
      state.menu = Array.isArray(list) ? list : [];
      clearBanner();
    } catch (error) {
      showError(error);
    } finally {
      state.loading = false;
      renderMenu();
    }
  }

  function groupedMenu() {
    const groups = new Map();
    for (const item of state.menu) {
      const category = item.category || "Main Course";
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push(item);
    }
    const order = CONFIG.CATEGORY_ORDER || [];
    return [...groups.entries()].sort(([a], [b]) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }

  function cartQuantity(id) {
    return state.cart.get(Number(id))?.quantity || 0;
  }

  function addToCart(item) {
    const id = Number(item.id);
    const existing = state.cart.get(id);
    state.cart.set(id, {
      id,
      name: item.name,
      price: Number(item.price),
      quantity: existing ? existing.quantity + 1 : 1,
    });
  }

  function changeQuantity(id, delta) {
    const item = state.cart.get(Number(id));
    if (!item) return;
    item.quantity += delta;
    if (item.quantity <= 0) state.cart.delete(Number(id));
  }

  function cartItems() {
    return [...state.cart.values()];
  }

  function subtotal() {
    return cartItems().reduce((sum, item) => sum + item.price * item.quantity, 0);
  }

  function renderMenu() {
    state.step = "menu";
    const groups = groupedMenu();
    const r = state.restaurant;
    const total = subtotal();
    const deposit = total * Number(CONFIG.DEPOSIT_RATE || 0.2);

    app.innerHTML = `
      ${pageHead(
        "Pre-order your food",
        `${r?.name || ""} — Table ${state.selectedTable?.table_number || ""} — ${formatDisplayDateTime(state.arrivalTime)}`,
        "tables"
      )}

      <div class="menu-layout">
        <div class="menu-col">
          <nav class="cats" aria-label="Menu categories">
            ${groups.map(([cat]) => `<a href="#cat-${esc(cat.toLowerCase().replace(/\\s+/g, '-'))}">${esc(cat)}</a>`).join("")}
          </nav>

          ${groups.length ? groups.map(([cat, items]) => `
            <section class="menu-cat" id="cat-${esc(cat.toLowerCase().replace(/\\s+/g, '-'))}">
              <h2>${esc(cat)}</h2>
              <div class="items">
                ${items.map(item => {
                  const qty = cartQuantity(item.id);
                  return `
                    <article class="item">
                      <div class="item-info">
                        <h3>${esc(item.name)}</h3>
                        ${item.description ? `<p class="muted" style="font-size: .88rem; margin: .2rem 0;">${esc(item.description)}</p>` : ""}
                        <span class="item-price">${money(item.price)}</span>
                      </div>
                      <div class="item-action">
                        ${qty > 0
                          ? `
                            <div class="stepper-qty" aria-label="Quantity for ${esc(item.name)}">
                              <button type="button" data-action="qty" data-id="${esc(item.id)}" data-delta="-1">−</button>
                              <span>${qty}</span>
                              <button type="button" data-action="qty" data-id="${esc(item.id)}" data-delta="1">+</button>
                            </div>
                          `
                          : `
                            <button class="add" type="button" data-action="add" data-id="${esc(item.id)}">
                              Add +
                            </button>
                          `
                        }
                      </div>
                    </article>
                  `;
                }).join("")}
              </div>
            </section>
          `).join("") : `<div class="empty"><h3>No menu items available</h3></div>`}
        </div>

        <aside class="cart panel">
          <h2>Your pre-order</h2>
          <dl class="kv">
            <div><dt>Restaurant</dt><dd>${esc(r?.name || "")}</dd></div>
            <div><dt>Table</dt><dd>Table ${esc(state.selectedTable?.table_number || "")}</dd></div>
            <div><dt>Arrival</dt><dd>${esc(formatDisplayDateTime(state.arrivalTime))}</dd></div>
          </dl>

          <div class="cart-items">
            ${cartItems().length ? cartItems().map(item => `
              <div class="line">
                <div>
                  <div class="line-name">${esc(item.name)}</div>
                  <div class="line-sub">${money(item.price)} each</div>
                </div>
                <div class="line-total">${money(item.price * item.quantity)}</div>
                <div class="stepper-qty">
                  <button type="button" data-action="qty" data-id="${esc(item.id)}" data-delta="-1">−</button>
                  <span>${item.quantity}</span>
                  <button type="button" data-action="qty" data-id="${esc(item.id)}" data-delta="1">+</button>
                </div>
              </div>
            `).join("") : `<p class="muted" style="text-align: center; margin: 1.5rem 0;">Add at least one dish to continue.</p>`}
          </div>

          <div class="totals">
            <div><span>Subtotal</span><span>${money(total)}</span></div>
            <div class="deposit"><span>20% Deposit due now</span><span>${money(deposit)}</span></div>
            <div class="rest-row"><span>Remaining 80% due at venue</span><span>${money(total - deposit)}</span></div>
          </div>

          <button class="btn primary block" type="button" data-action="checkout" ${cartItems().length ? "" : "disabled"}>
            Review & Reserve table →
          </button>
        </aside>
      </div>
    `;
  }

  // ==========================================================================
  // CHECKOUT DIALOG
  // ==========================================================================

  function openCheckoutDialog() {
    if (!state.restaurant || !state.selectedTable || !cartItems().length) return;

    const total = subtotal();
    const deposit = total * Number(CONFIG.DEPOSIT_RATE || 0.2);
    const user = state.currentUser;

    const customerNameValue = user ? user.name : "";
    const customerEmailValue = user ? user.email : "";
    const customerPhoneValue = user ? (user.phone || "") : "";

    dialogBody.innerHTML = `
      <div class="modal-inner">
        <div class="modal-icon ok" aria-hidden="true">✓</div>
        <h2 id="dlgTitle">Confirm your booking</h2>
        <p>Complete your booking details to place the reservation & pre-order.</p>

        <form id="checkoutForm">
          <div class="field" style="text-align:left">
            <label for="customerName">Your name *</label>
            <input id="customerName" name="customerName" required maxlength="120" value="${esc(customerNameValue)}" placeholder="Full name">
          </div>

          <div class="two" style="text-align:left">
            <div class="field">
              <label for="customerEmail">Email address</label>
              <input id="customerEmail" name="customerEmail" type="email" value="${esc(customerEmailValue)}" placeholder="name@example.com">
            </div>
            <div class="field">
              <label for="customerPhone">Phone number</label>
              <input id="customerPhone" name="customerPhone" value="${esc(customerPhoneValue)}" placeholder="+91 98765 43210">
            </div>
          </div>

          <dl class="kv">
            <div><dt>Restaurant</dt><dd>${esc(state.restaurant.name)}</dd></div>
            <div><dt>Table</dt><dd>Table ${esc(state.selectedTable.table_number)} (${state.selectedTable.capacity} seats)</dd></div>
            <div><dt>Arrival</dt><dd>${esc(formatDisplayDateTime(state.arrivalTime))}</dd></div>
            <div><dt>Food subtotal</dt><dd>${money(total)}</dd></div>
            <div class="strong"><dt>Deposit (20%)</dt><dd>${money(deposit)}</dd></div>
          </dl>

          ${!user ? `
            <div style="background: var(--bg); border: 1px dashed var(--line); border-radius: 8px; padding: .65rem; margin-bottom: 1rem; font-size: .84rem;">
              💡 Booking as guest. Have an account? <a href="#" data-action="open-auth">Sign in to save this booking to your profile</a>.
            </div>
          ` : ""}

          <p class="error-text" id="checkoutError" aria-live="polite"></p>

          <button class="btn primary block" type="submit">Confirm & Place Deposit</button>
          <button class="btn ghost block" type="button" data-action="close-dialog">Cancel</button>
        </form>
      </div>
    `;

    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }

    $("#customerName")?.focus();
  }

  async function submitCheckout(form) {
    const errorEl = $("#checkoutError", form);
    const name = form.customerName.value.trim();
    const email = form.customerEmail.value.trim();
    const phone = form.customerPhone.value.trim();

    if (!name) {
      errorEl.textContent = "Please enter your name.";
      return;
    }

    const slotError = validateSlot(state.arrivalTime);
    if (slotError) {
      errorEl.textContent = slotError;
      return;
    }

    const button = $("button[type=submit]", form);
    setLoading(button, true, "Confirming...");

    try {
      const result = await Api.checkout({
        restaurantId: Number(state.restaurant.id),
        tableId: Number(state.selectedTable.id),
        customerName: name,
        customerEmail: email || null,
        customerPhone: phone || null,
        arrivalTime: formatDateTimeForApi(state.arrivalTime),
        cartItems: cartItems().map(item => ({
          id: item.id,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
        })),
      });

      showConfirmation(result, name);
    } catch (error) {
      errorEl.textContent = error.message || "Could not complete the booking.";
      setLoading(button, false);
    }
  }

  function showConfirmation(result, name) {
    const total = Number(result.totalAmount || subtotal());
    const deposit = Number(result.depositPaid || total * 0.2);
    const orderedItems = cartItems();

    openDialog(`
      <div class="modal-inner" style="text-align: left;">
        <div style="text-align: center; margin-bottom: 1.25rem;">
          <div class="modal-icon ok" aria-hidden="true" style="margin: 0 auto .75rem;">✓</div>
          <h2 id="dlgTitle" style="color: var(--ok-ink); font-size: 1.5rem; margin-bottom: .3rem;">Booking Confirmed!</h2>
          <p style="margin: 0; color: var(--muted);">Thank you, <strong>${esc(name)}</strong>. Your table & pre-order have been confirmed.</p>
        </div>

        <dl class="kv">
          <div><dt>Booking Reference</dt><dd><strong style="font-size: 1.15rem; color: var(--accent-dark);">#${esc(result.bookingId)}</strong></dd></div>
          <div><dt>Restaurant</dt><dd><strong>${esc(state.restaurant?.name || "")}</strong></dd></div>
          <div><dt>Table Reserved</dt><dd><strong>Table ${esc(state.selectedTable?.table_number || "")}</strong> (${esc(state.selectedTable?.capacity || 4)} seats)</dd></div>
          <div><dt>Arrival Time</dt><dd>${esc(formatDisplayDateTime(state.arrivalTime))}</dd></div>
          <div><dt>Food Subtotal</dt><dd>${money(total)}</dd></div>
          <div class="strong" style="background: var(--ok-soft); padding: .5rem .75rem; border-radius: 10px; margin: .25rem 0;">
            <dt style="color: var(--ok-ink);">20% Deposit Paid</dt>
            <dd style="color: var(--ok-ink); font-size: 1.1rem;">${money(deposit)}</dd>
          </div>
          <div style="font-size: .86rem; color: var(--muted);"><dt>Remaining Due at Venue</dt><dd>${money(total - deposit)}</dd></div>
        </dl>

        ${orderedItems.length ? `
          <div class="booking-items" style="margin-bottom: 1.25rem;">
            <strong>Dishes Pre-ordered:</strong>
            <ul>
              ${orderedItems.map(item => `
                <li>${esc(item.quantity)}x ${esc(item.name)} — ${money(item.price * item.quantity)}</li>
              `).join("")}
            </ul>
          </div>
        ` : ""}

        <div style="display: flex; flex-direction: column; gap: .6rem; margin-top: .5rem;">
          ${state.currentUser ? `
            <button class="btn primary block" type="button" data-action="go-my-bookings">
              View in My Bookings →
            </button>
          ` : `
            <button class="btn ghost block" type="button" data-action="open-auth" data-tab="register_user">
              Create Account to Track Booking
            </button>
          `}
          <button class="btn ghost block" type="button" data-action="booking-done">
            Done & Return Home
          </button>
        </div>
      </div>
    `);

    showBanner(`🎉 Booking #${result.bookingId} confirmed successfully at ${state.restaurant?.name || 'the restaurant'}!`, "ok");
    state.cart.clear();
  }

  // ==========================================================================
  // CUSTOMER PORTAL (#my-bookings)
  // ==========================================================================

  async function renderCustomerBookings() {
    if (!state.currentUser) {
      app.innerHTML = `
        <div class="panel" style="max-width: 500px; margin: 3rem auto; text-align: center;">
          <h2>Sign in to view your bookings</h2>
          <p class="muted">You must be logged in to access your reservation history.</p>
          <button class="btn primary" type="button" data-action="open-auth">Sign In / Register</button>
        </div>
      `;
      return;
    }

    state.loading = true;
    app.innerHTML = `
      <div class="page-head">
        <a class="back" href="#discover">← Discover Restaurants</a>
        <h1>My Table Reservations</h1>
        <p class="addr">Welcome back, ${esc(state.currentUser.name)}.</p>
      </div>
      <div class="sk"></div>
    `;

    try {
      const bookings = await Api.myReservations();
      state.customerBookings = Array.isArray(bookings) ? bookings : [];

      app.innerHTML = `
        <div class="page-head">
          <a class="back" href="#discover">← Discover Restaurants</a>
          <h1>My Table Reservations</h1>
          <p class="addr">Your upcoming and past pre-ordered restaurant visits.</p>
        </div>

        <div class="booking-grid">
          ${state.customerBookings.length ? state.customerBookings.map(b => {
            const statusClass =
              b.status === "CONFIRMED" ? "badge-ok" : b.status === "COMPLETED" ? "badge-admin" : "badge-bad";

            return `
              <article class="booking-card">
                <div class="booking-card-head">
                  <div>
                    <h3 style="font-size: 1.15rem; margin-bottom: .25rem;">${esc(b.restaurant_name)}</h3>
                    <span class="muted" style="font-size: .85rem;">Booking #${esc(b.id)} • Table ${esc(b.table_number)}</span>
                  </div>
                  <span class="badge ${statusClass}">${esc(b.status)}</span>
                </div>
                <div class="booking-card-body">
                  <div><strong>Arrival:</strong> ${esc(formatDisplayDateTime(b.arrival_time))}</div>
                  <div><strong>Deposit Paid:</strong> ${money(b.deposit_paid)}</div>
                  <div><strong>Address:</strong> ${esc(b.restaurant_address)}</div>

                  ${b.order_items && b.order_items.length ? `
                    <div class="booking-items">
                      <strong>Pre-ordered Dishes:</strong>
                      <ul>
                        ${b.order_items.map(item => `
                          <li>${esc(item.quantity)}x ${esc(item.name)} (${money(item.price * item.quantity)})</li>
                        `).join("")}
                      </ul>
                    </div>
                  ` : ""}

                  <div style="margin-top: .75rem; padding-top: .75rem; border-top: 1px solid var(--line); display: flex; justify-content: flex-end; gap: .5rem; align-items: center; flex-wrap: wrap;">
                    ${b.status === "CONFIRMED" ? `
                      <button class="btn ghost btn-sm" type="button" data-action="open-customer-edit-booking" data-id="${b.id}" data-name="${esc(b.customer_name)}" data-phone="${esc(b.customer_phone || '')}" data-time="${esc(b.arrival_time)}" data-rest="${esc(b.restaurant_name)}">
                        ✏️ Edit Booking
                      </button>
                      <button class="btn ghost btn-sm" type="button" data-action="customer-cancel-booking" data-id="${b.id}" data-rest="${esc(b.restaurant_name)}" style="color: var(--bad);">
                        ✕ Cancel Booking
                      </button>
                    ` : b.status === "CANCELLED" ? `
                      <span class="muted" style="font-size: .84rem; font-weight: 600;">Booking was cancelled</span>
                    ` : `
                      <span class="muted" style="font-size: .84rem; font-weight: 600;">Visit completed</span>
                    `}
                  </div>
                </div>
              </article>
            `;
          }).join("") : `
            <div class="empty" style="grid-column: 1 / -1;">
              <h3>No bookings found yet</h3>
              <p>You haven't made any table reservations with pre-orders yet.</p>
              <a class="btn primary" href="#discover">Find a Table Now →</a>
            </div>
          `}
        </div>
      `;
    } catch (err) {
      showError(err);
    }
  }

  // ==========================================================================
  // RESTAURANT PARTNER PORTAL / DASHBOARD (#dashboard)
  // ==========================================================================

  async function renderRestaurantDashboard() {
    const user = state.currentUser;
    if (!user || (user.role !== "restaurant" && user.role !== "admin")) {
      app.innerHTML = `
        <div class="panel" style="max-width: 520px; margin: 3rem auto; text-align: center;">
          <h2>Restaurant Partner Access Required</h2>
          <p class="muted">You must be logged in with a Restaurant Partner or Administrator account to access the dashboard.</p>
          <button class="btn primary" type="button" data-action="open-auth" data-tab="login">Sign In</button>
        </div>
      `;
      return;
    }

    state.loading = true;
    app.innerHTML = `<div class="sk" style="margin: 2rem 0;"></div>`;

    try {
      const restId = state.partnerActiveRestId || (user.role === "restaurant" ? user.restaurant_id : null);
      const data = await Api.partner.getMyRestaurant(restId);
      state.cachedPartnerData = data;
      const r = data.restaurant;

      // If user is admin, allow switching between all restaurants
      let adminRestSelector = "";
      if (user.role === "admin") {
        const allRests = await Api.admin.getRestaurants();
        adminRestSelector = `
          <div style="background: #EBF8FF; border: 1px solid #BEE3F8; border-radius: 10px; padding: .75rem 1rem; margin-bottom: 1.5rem; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .75rem;">
            <div>
              <strong style="color: #2B6CB0;">Admin Restaurant Switcher:</strong>
              <span style="font-size: .88rem; color: #4A5568;">Currently viewing <strong>${esc(r.name)}</strong></span>
            </div>
            <select id="adminPartnerSwitch" style="padding: .4rem .75rem; border-radius: 8px; border: 1.5px solid #CBD5E0; min-height: auto; width: auto; font-weight: 700;">
              ${allRests.map(item => `
                <option value="${item.id}" ${item.id === r.id ? "selected" : ""}>${esc(item.name)} (ID: ${item.id})</option>
              `).join("")}
            </select>
          </div>
        `;
      }

      app.innerHTML = `
        <div class="page-head" style="margin-bottom: .5rem;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1rem;">
            <div>
              <h1>${esc(r.name)} — Partner Dashboard</h1>
              <p class="addr">${esc(r.address)} • Hours: ${esc(r.opening_time || "09:00")} – ${esc(r.closing_time || "22:00")}</p>
            </div>
            <a class="btn ghost btn-sm" href="#tables" data-action="preview-as-guest" data-id="${r.id}">
              👁️ View live guest booking page
            </a>
          </div>
        </div>

        ${adminRestSelector}

        <!-- Partner Tabs -->
        <div class="tab-bar">
          <button type="button" class="tab-btn ${state.partnerTab === 'bookings' ? 'active' : ''}" data-action="partner-tab" data-tab="bookings">
            📋 Live Bookings (${data.reservations.length})
          </button>
          <button type="button" class="tab-btn ${state.partnerTab === 'tables' ? 'active' : ''}" data-action="partner-tab" data-tab="tables">
            🪑 Floorplan & Tables (${data.tables.length})
          </button>
          <button type="button" class="tab-btn ${state.partnerTab === 'menu' ? 'active' : ''}" data-action="partner-tab" data-tab="menu">
            🍲 Menu Items (${data.menuItems.length})
          </button>
          <button type="button" class="tab-btn ${state.partnerTab === 'profile' ? 'active' : ''}" data-action="partner-tab" data-tab="profile">
            ⚙️ Restaurant Profile
          </button>
        </div>

        <!-- Tab 1: Live Bookings -->
        <div id="partnerTabBookings" style="${state.partnerTab === 'bookings' ? '' : 'display:none;'}">
          <div class="section-header">
            <h2>Incoming Reservations & Pre-orders</h2>
          </div>
          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th>Arrival Time</th>
                  <th>Table</th>
                  <th>Deposit Paid</th>
                  <th>Dishes Ordered</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${data.reservations.length ? data.reservations.map(res => {
                  const statusClass =
                    res.status === "CONFIRMED" ? "badge-ok" : res.status === "COMPLETED" ? "badge-admin" : "badge-bad";

                  return `
                    <tr>
                      <td><strong>#${esc(res.id)}</strong></td>
                      <td><strong>${esc(res.customer_name)}</strong></td>
                      <td>
                        <div>${esc(res.customer_phone || "—")}</div>
                        <div class="muted" style="font-size:.82rem;">${esc(res.customer_email || "")}</div>
                      </td>
                      <td>${esc(formatDisplayDateTime(res.arrival_time))}</td>
                      <td><strong>Table ${esc(res.table_number)}</strong></td>
                      <td><strong>${money(res.deposit_paid)}</strong></td>
                      <td style="font-size: .86rem;">
                        ${(res.order_items || []).map(i => `${i.quantity}x ${esc(i.name)}`).join(", ") || "No items"}
                      </td>
                      <td><span class="badge ${statusClass}">${esc(res.status)}</span></td>
                      <td>
                        <div class="table-actions" style="flex-wrap: wrap; gap: .3rem;">
                          <select data-action="update-booking-status" data-id="${res.id}" style="padding: .25rem .5rem; min-height: auto; font-size: .82rem; border-radius: 6px;">
                            <option value="CONFIRMED" ${res.status === "CONFIRMED" ? "selected" : ""}>Confirmed</option>
                            <option value="COMPLETED" ${res.status === "COMPLETED" ? "selected" : ""}>Completed</option>
                            <option value="CANCELLED" ${res.status === "CANCELLED" ? "selected" : ""}>Cancelled</option>
                          </select>
                          <button class="btn ghost btn-sm" type="button" data-action="open-partner-edit-booking" data-id="${res.id}" data-name="${esc(res.customer_name)}" data-phone="${esc(res.customer_phone || '')}" data-time="${esc(res.arrival_time)}" data-status="${res.status}">Edit</button>
                          <button class="btn ghost btn-sm" type="button" data-action="partner-delete-booking" data-id="${res.id}" style="color: var(--bad);">Delete</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join("") : `
                  <tr><td colspan="9" style="text-align:center; padding: 2rem;" class="muted">No reservations yet.</td></tr>
                `}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Tab 2: Tables & Floorplan -->
        <div id="partnerTabTables" style="${state.partnerTab === 'tables' ? '' : 'display:none;'}">
          <div class="section-header">
            <h2>Floorplan & Seating Configuration</h2>
            <button class="btn primary btn-sm" type="button" data-action="open-add-table">+ Add New Table</button>
          </div>

          <div class="floor" style="height: 300px; margin-bottom: 1.5rem;">
            ${data.tables.map(t => {
              const cap = Number(t.capacity) || 2;
              let w = 70, h = 70, radius = "50%";
              if (cap > 2 && cap <= 4) { w = 90; h = 80; radius = "12px"; }
              else if (cap > 4) { w = 120; h = 90; radius = "16px"; }

              return `
                <div class="tbl avail" style="position:absolute; left:${t.pos_x}%; top:${t.pos_y}%; width:${w}px; height:${h}px; border-radius:${radius}; transform:translate(-50%, -50%); display:flex; flex-direction:column; align-items:center; justify-content:center;">
                  <span class="tn">${esc(t.table_number)}</span>
                  <small>${esc(t.capacity)} seats</small>
                </div>
              `;
            }).join("")}
          </div>

          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Table Label</th>
                  <th>Seating Capacity</th>
                  <th>Floor X Position</th>
                  <th>Floor Y Position</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${data.tables.map(t => `
                  <tr>
                    <td><strong>${esc(t.table_number)}</strong></td>
                    <td>${esc(t.capacity)} guests</td>
                    <td>${esc(t.pos_x)}%</td>
                    <td>${esc(t.pos_y)}%</td>
                    <td>
                      <div class="table-actions">
                        <button class="btn ghost btn-sm" type="button" data-action="open-edit-table" data-id="${t.id}" data-num="${esc(t.table_number)}" data-cap="${t.capacity}" data-x="${t.pos_x}" data-y="${t.pos_y}">Edit</button>
                        <button class="btn ghost btn-sm" type="button" data-action="delete-table" data-id="${t.id}" style="color: var(--bad);">Delete</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Tab 3: Menu Items -->
        <div id="partnerTabMenu" style="${state.partnerTab === 'menu' ? '' : 'display:none;'}">
          <div class="section-header">
            <h2>Menu Catalog</h2>
            <button class="btn primary btn-sm" type="button" data-action="open-add-dish">+ Add New Dish</button>
          </div>

          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Photo</th>
                  <th>Dish Name</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Description</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${data.menuItems.length ? data.menuItems.map(item => `
                  <tr>
                    <td style="width: 60px;">
                      <img src="${esc(item.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=120')}" alt="" style="width: 48px; height: 48px; object-fit: cover; border-radius: 8px;">
                    </td>
                    <td><strong>${esc(item.name)}</strong></td>
                    <td><span class="badge" style="background: var(--bg);">${esc(item.category || "Main")}</span></td>
                    <td><strong>${money(item.price)}</strong></td>
                    <td style="max-width: 250px; font-size: .85rem;" class="muted">${esc(item.description || "—")}</td>
                    <td>
                      <div class="table-actions">
                        <button class="btn ghost btn-sm" type="button" data-action="open-edit-dish" data-id="${item.id}" data-name="${esc(item.name)}" data-price="${item.price}" data-cat="${esc(item.category)}" data-desc="${esc(item.description || '')}" data-img="${esc(item.image_url || '')}">Edit</button>
                        <button class="btn ghost btn-sm" type="button" data-action="delete-dish" data-id="${item.id}" style="color: var(--bad);">Delete</button>
                      </div>
                    </td>
                  </tr>
                `).join("") : `
                  <tr><td colspan="6" style="text-align:center; padding: 2rem;" class="muted">No dishes added yet.</td></tr>
                `}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Tab 4: Restaurant Profile Form -->
        <div id="partnerTabProfile" style="${state.partnerTab === 'profile' ? '' : 'display:none;'}">
          <div class="section-header">
            <h2>Edit Restaurant Profile</h2>
          </div>
          <form id="partnerProfileForm" class="panel" style="max-width: 700px;">
            <div class="field">
              <label for="profName">Restaurant Name</label>
              <input id="profName" name="name" value="${esc(r.name)}" required>
            </div>
            <div class="field">
              <label for="profAddress">Address</label>
              <input id="profAddress" name="address" value="${esc(r.address)}" required>
            </div>
            <div class="two">
              <div class="field">
                <label for="profLat">Latitude</label>
                <input id="profLat" name="lat" type="number" step="any" value="${r.lat}" required>
              </div>
              <div class="field">
                <label for="profLng">Longitude</label>
                <input id="profLng" name="lng" type="number" step="any" value="${r.lng}" required>
              </div>
            </div>
            <div class="two">
              <div class="field">
                <label for="profOpen">Opening Time</label>
                <input id="profOpen" name="opening_time" type="time" value="${r.opening_time || '09:00'}">
              </div>
              <div class="field">
                <label for="profClose">Closing Time</label>
                <input id="profClose" name="closing_time" type="time" value="${r.closing_time || '22:00'}">
              </div>
            </div>
            <div class="field">
              <label for="profImg">Cover Image URL</label>
              <input id="profImg" name="image_url" type="url" value="${esc(r.image_url || '')}">
            </div>
            <button class="btn primary" type="submit">Save Restaurant Details</button>
          </form>
        </div>
      `;
    } catch (err) {
      showError(err);
    }
  }

  // ==========================================================================
  // ADMIN PORTAL (#admin)
  // ==========================================================================

  async function renderAdminPortal() {
    const user = state.currentUser;
    if (!user || user.role !== "admin") {
      app.innerHTML = `
        <div class="panel" style="max-width: 520px; margin: 3rem auto; text-align: center;">
          <h2>Administrator Access Required</h2>
          <p class="muted">You must be logged in as an Administrator to view and edit system settings.</p>
          <button class="btn primary" type="button" data-action="demo-login" data-email="admin@tablemate.com" data-pass="admin123">
            👑 Quick Login as Admin
          </button>
        </div>
      `;
      return;
    }

    state.loading = true;
    app.innerHTML = `<div class="sk" style="margin: 2rem 0;"></div>`;

    try {
      const [overview, restaurants, users, reservations] = await Promise.all([
        Api.admin.overview(),
        Api.admin.getRestaurants(),
        Api.admin.getUsers(),
        Api.admin.getReservations(),
      ]);

      state.cachedAdminData = { overview, restaurants, users, reservations };

      app.innerHTML = `
        <div class="page-head" style="margin-bottom: .5rem;">
          <h1>Tablemate Admin Portal</h1>
          <p class="addr">Manage all restaurants, user roles & permissions, and monitor reservations across the entire system.</p>
        </div>

        <!-- Admin Tabs -->
        <div class="tab-bar">
          <button type="button" class="tab-btn ${state.adminTab === 'overview' ? 'active' : ''}" data-action="admin-tab" data-tab="overview">
            📊 System Overview
          </button>
          <button type="button" class="tab-btn ${state.adminTab === 'restaurants' ? 'active' : ''}" data-action="admin-tab" data-tab="restaurants">
            🍽️ Restaurants (${restaurants.length})
          </button>
          <button type="button" class="tab-btn ${state.adminTab === 'users' ? 'active' : ''}" data-action="admin-tab" data-tab="users">
            👥 Users (${users.length})
          </button>
          <button type="button" class="tab-btn ${state.adminTab === 'reservations' ? 'active' : ''}" data-action="admin-tab" data-tab="reservations">
            📅 All Bookings (${reservations.length})
          </button>
        </div>

        <!-- Tab 1: Overview -->
        <div id="adminTabOverview" style="${state.adminTab === 'overview' ? '' : 'display:none;'}">
          <div class="stats-grid">
            <div class="stat-card">
              <span class="stat-num">${overview.restaurantsCount}</span>
              <span class="stat-label">Active Restaurants</span>
            </div>
            <div class="stat-card">
              <span class="stat-num">${overview.usersCount}</span>
              <span class="stat-label">Registered Users</span>
            </div>
            <div class="stat-card">
              <span class="stat-num">${overview.bookingsCount}</span>
              <span class="stat-label">Total Reservations</span>
            </div>
            <div class="stat-card">
              <span class="stat-num">${money(overview.depositsTotal)}</span>
              <span class="stat-label">Total Deposits Collected</span>
            </div>
          </div>

          <div class="panel" style="margin-bottom: 2rem;">
            <h3>User Role Breakdown</h3>
            <div style="display: flex; gap: 1rem; margin-top: .75rem; flex-wrap: wrap;">
              ${(overview.roleBreakdown || []).map(rb => `
                <div style="background: var(--bg); padding: .75rem 1.25rem; border-radius: 12px; font-weight: 700;">
                  <span class="badge ${rb.role === 'admin' ? 'badge-admin' : rb.role === 'restaurant' ? 'badge-rest' : 'badge-user'}">${esc(rb.role)}</span>
                  <span style="font-size: 1.2rem; margin-left: .5rem;">${esc(rb.count)}</span>
                </div>
              `).join("")}
            </div>
          </div>
        </div>

        <!-- Tab 2: Restaurants Management -->
        <div id="adminTabRestaurants" style="${state.adminTab === 'restaurants' ? '' : 'display:none;'}">
          <div class="section-header">
            <h2>Restaurants</h2>
            <button class="btn primary btn-sm" type="button" data-action="admin-open-add-restaurant">+ Add New Restaurant</button>
          </div>

          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Restaurant Name</th>
                  <th>Address</th>
                  <th>Hours</th>
                  <th>Tables</th>
                  <th>Menu</th>
                  <th>Owner</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${restaurants.map(r => `
                  <tr>
                    <td><strong>#${r.id}</strong></td>
                    <td><strong>${esc(r.name)}</strong></td>
                    <td>${esc(r.address)}</td>
                    <td>${esc(r.opening_time || "09:00")} – ${esc(r.closing_time || "22:00")}</td>
                    <td><span class="badge" style="background: var(--bg);">${r.tables_count || 0} tables</span></td>
                    <td><span class="badge" style="background: var(--bg);">${r.menu_count || 0} dishes</span></td>
                    <td>
                      ${r.owner_email ? `<div>${esc(r.owner_name)}</div><div class="muted" style="font-size:.82rem;">${esc(r.owner_email)}</div>` : `<span class="muted">Unassigned</span>`}
                    </td>
                    <td>
                      <div class="table-actions">
                        <button class="btn ghost btn-sm" type="button" data-action="admin-open-edit-restaurant" data-id="${r.id}">Edit</button>
                        <button class="btn ghost btn-sm" type="button" data-action="admin-manage-restaurant" data-id="${r.id}" title="Manage in Partner Portal">Manage</button>
                        <button class="btn ghost btn-sm" type="button" data-action="admin-delete-restaurant" data-id="${r.id}" style="color: var(--bad);">Delete</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Tab 3: Users Management -->
        <div id="adminTabUsers" style="${state.adminTab === 'users' ? '' : 'display:none;'}">
          <div class="section-header">
            <h2>User Accounts</h2>
            <button class="btn primary btn-sm" type="button" data-action="admin-open-add-user">+ Add New User</button>
          </div>

          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Linked Restaurant</th>
                  <th>Phone</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${users.map(u => {
                  const roleBadgeClass =
                    u.role === "admin" ? "badge-admin" : u.role === "restaurant" ? "badge-rest" : "badge-user";

                  return `
                    <tr>
                      <td><strong>#${u.id}</strong></td>
                      <td><strong>${esc(u.name)}</strong></td>
                      <td>${esc(u.email)}</td>
                      <td><span class="badge ${roleBadgeClass}">${esc(u.role)}</span></td>
                      <td>${u.restaurant_name ? `<strong>${esc(u.restaurant_name)}</strong>` : `<span class="muted">—</span>`}</td>
                      <td>${esc(u.phone || "—")}</td>
                      <td>
                        <div class="table-actions">
                          <button class="btn ghost btn-sm" type="button" data-action="admin-open-edit-user" data-id="${u.id}" data-name="${esc(u.name)}" data-email="${esc(u.email)}" data-role="${u.role}" data-phone="${esc(u.phone || '')}" data-rest="${u.restaurant_id || ''}">Edit</button>
                          ${u.id !== user.id ? `
                            <button class="btn ghost btn-sm" type="button" data-action="admin-delete-user" data-id="${u.id}" style="color: var(--bad);">Delete</button>
                          ` : ""}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Tab 4: All Bookings -->
        <div id="adminTabReservations" style="${state.adminTab === 'reservations' ? '' : 'display:none;'}">
          <div class="section-header">
            <h2>All Reservations & Pre-orders</h2>
          </div>

          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Restaurant</th>
                  <th>Customer</th>
                  <th>Arrival</th>
                  <th>Table</th>
                  <th>Deposit Paid</th>
                  <th>Order Items</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${reservations.length ? reservations.map(res => {
                  const statusClass =
                    res.status === "CONFIRMED" ? "badge-ok" : res.status === "COMPLETED" ? "badge-admin" : "badge-bad";

                  return `
                    <tr>
                      <td><strong>#${res.id}</strong></td>
                      <td><strong>${esc(res.restaurant_name)}</strong></td>
                      <td>
                        <strong>${esc(res.customer_name)}</strong>
                        <div class="muted" style="font-size:.82rem;">${esc(res.customer_email || "")}</div>
                      </td>
                      <td>${esc(formatDisplayDateTime(res.arrival_time))}</td>
                      <td>Table ${esc(res.table_number)}</td>
                      <td><strong>${money(res.deposit_paid)}</strong></td>
                      <td style="font-size: .86rem;">
                        ${(res.order_items || []).map(i => `${i.quantity}x ${esc(i.name)}`).join(", ") || "No items"}
                      </td>
                      <td><span class="badge ${statusClass}">${esc(res.status)}</span></td>
                      <td>
                        <div class="table-actions">
                          <button class="btn ghost btn-sm" type="button" data-action="open-partner-edit-booking" data-id="${res.id}" data-name="${esc(res.customer_name)}" data-phone="${esc(res.customer_phone || '')}" data-time="${esc(res.arrival_time)}" data-status="${res.status}">Edit</button>
                          <button class="btn ghost btn-sm" type="button" data-action="partner-delete-booking" data-id="${res.id}" style="color: var(--bad);">Delete</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join("") : `
                  <tr><td colspan="9" style="text-align:center; padding: 2rem;" class="muted">No reservations recorded yet.</td></tr>
                `}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } catch (err) {
      showError(err);
    }
  }

  // ==========================================================================
  // ROUTING DISPATCHER
  // ==========================================================================

  async function handleRoute() {
    const hash = location.hash.replace("#", "") || "discover";

    // Update nav active classes
    $$("#mainNav a").forEach(a => {
      const target = a.getAttribute("href")?.replace("#", "");
      if (target === hash) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });

    if (hash === "admin") {
      renderAdminPortal();
    } else if (hash === "dashboard") {
      renderRestaurantDashboard();
    } else if (hash === "my-bookings") {
      renderCustomerBookings();
    } else if (hash === "partner") {
      if (state.currentUser && state.currentUser.role === "restaurant") {
        location.hash = "#dashboard";
      } else {
        openAuthDialog("register_rest");
      }
    } else if (hash === "tables" && state.restaurant) {
      renderTables();
      await loadTables();
    } else if (hash === "menu" && state.selectedTable) {
      renderMenu();
    } else {
      renderDiscover();
    }
  }

  // ==========================================================================
  // GLOBAL EVENT LISTENERS (Clicks, Submits, Changes)
  // ==========================================================================

  window.addEventListener("hashchange", handleRoute);

  document.addEventListener("click", async e => {
    const actionBtn = e.target.closest("[data-action]");
    if (!actionBtn) return;

    const action = actionBtn.dataset.action;
    const id = actionBtn.dataset.id;

    // --- Discover & Booking Navigation ---
    if (action === "choose-restaurant") chooseRestaurant(id);
    if (action === "select-table") {
      state.selectedTable = state.tables.find(t => Number(t.id) === Number(id));
      renderTables();
    }
    if (action === "continue-menu") openMenu();
    if (action === "add") {
      const item = state.menu.find(m => Number(m.id) === Number(id));
      if (item) {
        addToCart(item);
        renderMenu();
      }
    }
    if (action === "qty") {
      const delta = parseInt(actionBtn.dataset.delta, 10);
      changeQuantity(id, delta);
      renderMenu();
    }
    if (action === "checkout") openCheckoutDialog();
    if (action === "go-my-bookings") {
      closeDialog();
      state.selectedTable = null;
      state.cart.clear();
      location.hash = "#my-bookings";
    }
    if (action === "booking-done") {
      closeDialog();
      state.selectedTable = null;
      state.cart.clear();
      location.hash = "#discover";
    }
    if (action === "close-dialog") closeDialog();
    if (action === "dismiss-banner") clearBanner();
    if (action === "refresh") loadRestaurants();
    if (action === "use-location") {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          pos => {
            state.location = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            state.locationSource = "gps";
            loadRestaurants();
          },
          () => showError({ message: "Could not retrieve your location." })
        );
      }
    }

    // --- Authentication Actions ---
    if (action === "open-auth") {
      const defaultTab = actionBtn.dataset.tab || "login";
      openAuthDialog(defaultTab);
    }

    if (action === "auth-tab") {
      const tab = actionBtn.dataset.tab;
      $$(".tab-btn", dialogBody).forEach(btn => btn.classList.toggle("active", btn.dataset.tab === tab));
      $("#loginForm").style.display = tab === "login" ? "" : "none";
      $("#customerRegisterForm").style.display = tab === "register_user" ? "" : "none";
      $("#partnerRegisterForm").style.display = tab === "register_rest" ? "" : "none";
    }

    if (action === "demo-login") {
      const email = actionBtn.dataset.email;
      const pass = actionBtn.dataset.pass;
      setLoading(actionBtn, true, "Logging in...");
      try {
        const res = await Api.login(email, pass);
        state.currentUser = res.user;
        renderNavAuth();
        closeDialog();
        showBanner(`Logged in as ${res.user.name} (${res.user.role})!`, "ok");
        if (res.user.role === "admin") location.hash = "#admin";
        else if (res.user.role === "restaurant") location.hash = "#dashboard";
        else handleRoute();
      } catch (err) {
        showError(err);
        setLoading(actionBtn, false);
      }
    }

    if (action === "logout") {
      Api.logout();
      state.currentUser = null;
      state.partnerActiveRestId = null;
      renderNavAuth();
      location.hash = "#discover";
      showBanner("You have been signed out.", "info");
    }

    // --- Partner Portal Tabs & Actions ---
    if (action === "partner-tab") {
      state.partnerTab = actionBtn.dataset.tab;
      renderRestaurantDashboard();
    }

    if (action === "preview-as-guest") {
      const rest = (state.cachedAdminData.restaurants || []).find(r => Number(r.id) === Number(id)) || state.cachedPartnerData.restaurant;
      if (rest) chooseRestaurant(rest.id);
    }

    if (action === "open-add-table") {
      openDialog(`
        <div class="modal-inner" style="text-align: left;">
          <h2 style="margin-bottom: 1rem;">Add Table</h2>
          <form id="addTableForm">
            <div class="field">
              <label for="newTableNum">Table Number / Label</label>
              <input id="newTableNum" name="table_number" required placeholder="e.g. T5">
            </div>
            <div class="field">
              <label for="newTableCap">Capacity (Guests)</label>
              <select id="newTableCap" name="capacity">
                <option value="2">2 Guests</option>
                <option value="4" selected>4 Guests</option>
                <option value="6">6 Guests</option>
                <option value="8">8 Guests (Large)</option>
              </select>
            </div>
            <div class="two">
              <div class="field">
                <label for="newTableX">Floor X Position (%)</label>
                <input id="newTableX" name="pos_x" type="number" min="5" max="95" value="50" required>
              </div>
              <div class="field">
                <label for="newTableY">Floor Y Position (%)</label>
                <input id="newTableY" name="pos_y" type="number" min="5" max="95" value="50" required>
              </div>
            </div>
            <p class="error-text" id="addTableError"></p>
            <button class="btn primary block" type="submit">Create Table</button>
            <button class="btn ghost block" type="button" data-action="close-dialog">Cancel</button>
          </form>
        </div>
      `);
    }

    if (action === "open-edit-table") {
      const tableId = actionBtn.dataset.id;
      const num = actionBtn.dataset.num;
      const cap = actionBtn.dataset.cap;
      const x = actionBtn.dataset.x;
      const y = actionBtn.dataset.y;

      openDialog(`
        <div class="modal-inner" style="text-align: left;">
          <h2 style="margin-bottom: 1rem;">Edit Table ${esc(num)}</h2>
          <form id="editTableForm" data-id="${tableId}">
            <div class="field">
              <label for="editTableNum">Table Label</label>
              <input id="editTableNum" name="table_number" value="${esc(num)}" required>
            </div>
            <div class="field">
              <label for="editTableCap">Capacity (Guests)</label>
              <select id="editTableCap" name="capacity">
                <option value="2" ${cap == 2 ? 'selected' : ''}>2 Guests</option>
                <option value="4" ${cap == 4 ? 'selected' : ''}>4 Guests</option>
                <option value="6" ${cap == 6 ? 'selected' : ''}>6 Guests</option>
                <option value="8" ${cap == 8 ? 'selected' : ''}>8 Guests</option>
              </select>
            </div>
            <div class="two">
              <div class="field">
                <label for="editTableX">Floor X Position (%)</label>
                <input id="editTableX" name="pos_x" type="number" min="5" max="95" value="${x}" required>
              </div>
              <div class="field">
                <label for="editTableY">Floor Y Position (%)</label>
                <input id="editTableY" name="pos_y" type="number" min="5" max="95" value="${y}" required>
              </div>
            </div>
            <p class="error-text" id="editTableError"></p>
            <button class="btn primary block" type="submit">Save Changes</button>
            <button class="btn ghost block" type="button" data-action="close-dialog">Cancel</button>
          </form>
        </div>
      `);
    }

    if (action === "delete-table") {
      if (!confirm("Are you sure you want to delete this table?")) return;
      try {
        await Api.partner.deleteTable(id, state.partnerActiveRestId);
        showBanner("Table deleted.", "ok");
        renderRestaurantDashboard();
      } catch (err) {
        showError(err);
      }
    }

    if (action === "open-add-dish") {
      openDialog(`
        <div class="modal-inner" style="text-align: left;">
          <h2 style="margin-bottom: 1rem;">Add Menu Dish</h2>
          <form id="addDishForm">
            <div class="field">
              <label for="dishName">Dish Name *</label>
              <input id="dishName" name="name" required placeholder="e.g. Garlic Herb Bread">
            </div>
            <div class="two">
              <div class="field">
                <label for="dishPrice">Price (${CONFIG.CURRENCY}) *</label>
                <input id="dishPrice" name="price" type="number" step="0.01" required placeholder="249">
              </div>
              <div class="field">
                <label for="dishCategory">Category</label>
                <input id="dishCategory" name="category" placeholder="Appetizers, Main Course, Desserts, Beverages" value="Main Course">
              </div>
            </div>
            <div class="field">
              <label for="dishDesc">Description</label>
              <input id="dishDesc" name="description" placeholder="Brief description of the dish">
            </div>
            <div class="field">
              <label for="dishImg">Image URL</label>
              <input id="dishImg" name="image_url" type="url" placeholder="https://images.unsplash.com/photo-...">
            </div>
            <p class="error-text" id="addDishError"></p>
            <button class="btn primary block" type="submit">Add Dish to Menu</button>
            <button class="btn ghost block" type="button" data-action="close-dialog">Cancel</button>
          </form>
        </div>
      `);
    }

    if (action === "open-edit-dish") {
      const dishId = actionBtn.dataset.id;
      const name = actionBtn.dataset.name;
      const price = actionBtn.dataset.price;
      const cat = actionBtn.dataset.cat;
      const desc = actionBtn.dataset.desc;
      const img = actionBtn.dataset.img;

      openDialog(`
        <div class="modal-inner" style="text-align: left;">
          <h2 style="margin-bottom: 1rem;">Edit Dish</h2>
          <form id="editDishForm" data-id="${dishId}">
            <div class="field">
              <label for="editDishName">Dish Name *</label>
              <input id="editDishName" name="name" value="${esc(name)}" required>
            </div>
            <div class="two">
              <div class="field">
                <label for="editDishPrice">Price (${CONFIG.CURRENCY}) *</label>
                <input id="editDishPrice" name="price" type="number" step="0.01" value="${price}" required>
              </div>
              <div class="field">
                <label for="editDishCategory">Category</label>
                <input id="editDishCategory" name="category" value="${esc(cat)}">
              </div>
            </div>
            <div class="field">
              <label for="editDishDesc">Description</label>
              <input id="editDishDesc" name="description" value="${esc(desc)}">
            </div>
            <div class="field">
              <label for="editDishImg">Image URL</label>
              <input id="editDishImg" name="image_url" type="url" value="${esc(img)}">
            </div>
            <p class="error-text" id="editDishError"></p>
            <button class="btn primary block" type="submit">Save Changes</button>
            <button class="btn ghost block" type="button" data-action="close-dialog">Cancel</button>
          </form>
        </div>
      `);
    }

    if (action === "delete-dish") {
      if (!confirm("Are you sure you want to delete this menu dish?")) return;
      try {
        await Api.partner.deleteMenuItem(id, state.partnerActiveRestId);
        showBanner("Menu item deleted.", "ok");
        renderRestaurantDashboard();
      } catch (err) {
        showError(err);
      }
    }

    // --- Admin Portal Tabs & Actions ---
    if (action === "admin-tab") {
      state.adminTab = actionBtn.dataset.tab;
      renderAdminPortal();
    }

    if (action === "admin-manage-restaurant") {
      state.partnerActiveRestId = parseInt(id, 10);
      location.hash = "#dashboard";
    }

    if (action === "admin-open-add-restaurant") {
      const users = state.cachedAdminData.users || [];
      const partnerUsers = users.filter(u => u.role === "restaurant" || u.role === "admin");

      openDialog(`
        <div class="modal-inner" style="text-align: left;">
          <h2 style="margin-bottom: 1rem;">Add New Restaurant</h2>
          <form id="adminAddRestForm">
            <div class="field">
              <label for="newRestName">Restaurant Name *</label>
              <input id="newRestName" name="name" required placeholder="e.g. Udupi Sri Krishna Bhavan">
            </div>
            <div class="field">
              <label for="newRestAddr">Address *</label>
              <input id="newRestAddr" name="address" required placeholder="Street, area, Bengaluru">
            </div>
            <div class="two">
              <div class="field">
                <label for="newRestLat">Latitude</label>
                <input id="newRestLat" name="lat" type="number" step="any" value="12.9427" required>
              </div>
              <div class="field">
                <label for="newRestLng">Longitude</label>
                <input id="newRestLng" name="lng" type="number" step="any" value="77.5714" required>
              </div>
            </div>
            <div class="two">
              <div class="field">
                <label for="newRestOpen">Opening Time</label>
                <input id="newRestOpen" name="opening_time" type="time" value="09:00">
              </div>
              <div class="field">
                <label for="newRestClose">Closing Time</label>
                <input id="newRestClose" name="closing_time" type="time" value="22:00">
              </div>
            </div>
            <div class="field">
              <label for="newRestImg">Cover Photo URL</label>
              <input id="newRestImg" name="image_url" type="url" placeholder="https://images.unsplash.com/photo-...">
            </div>
            <div class="field">
              <label for="newRestOwner">Assign Owner (User Account)</label>
              <select id="newRestOwner" name="owner_id">
                <option value="">-- No Owner Assigned --</option>
                ${partnerUsers.map(u => `<option value="${u.id}">${esc(u.name)} (${esc(u.email)})</option>`).join("")}
              </select>
            </div>
            <p class="error-text" id="adminAddRestError"></p>
            <button class="btn primary block" type="submit">Create Restaurant</button>
            <button class="btn ghost block" type="button" data-action="close-dialog">Cancel</button>
          </form>
        </div>
      `);
    }

    if (action === "admin-open-edit-restaurant") {
      const rest = (state.cachedAdminData.restaurants || []).find(r => Number(r.id) === Number(id));
      if (!rest) return;
      const users = state.cachedAdminData.users || [];

      openDialog(`
        <div class="modal-inner" style="text-align: left;">
          <h2 style="margin-bottom: 1rem;">Edit Restaurant #${rest.id}</h2>
          <form id="adminEditRestForm" data-id="${rest.id}">
            <div class="field">
              <label for="editRestName">Restaurant Name *</label>
              <input id="editRestName" name="name" value="${esc(rest.name)}" required>
            </div>
            <div class="field">
              <label for="editRestAddr">Address *</label>
              <input id="editRestAddr" name="address" value="${esc(rest.address)}" required>
            </div>
            <div class="two">
              <div class="field">
                <label for="editRestLat">Latitude</label>
                <input id="editRestLat" name="lat" type="number" step="any" value="${rest.lat}" required>
              </div>
              <div class="field">
                <label for="editRestLng">Longitude</label>
                <input id="editRestLng" name="lng" type="number" step="any" value="${rest.lng}" required>
              </div>
            </div>
            <div class="two">
              <div class="field">
                <label for="editRestOpen">Opening Time</label>
                <input id="editRestOpen" name="opening_time" type="time" value="${rest.opening_time || '09:00'}">
              </div>
              <div class="field">
                <label for="editRestClose">Closing Time</label>
                <input id="editRestClose" name="closing_time" type="time" value="${rest.closing_time || '22:00'}">
              </div>
            </div>
            <div class="field">
              <label for="editRestImg">Cover Photo URL</label>
              <input id="editRestImg" name="image_url" type="url" value="${esc(rest.image_url || '')}">
            </div>
            <div class="field">
              <label for="editRestOwner">Assigned Owner Account</label>
              <select id="editRestOwner" name="owner_id">
                <option value="">-- No Owner Assigned --</option>
                ${users.map(u => `
                  <option value="${u.id}" ${u.id === rest.owner_id ? 'selected' : ''}>${esc(u.name)} (${esc(u.email)} - ${esc(u.role)})</option>
                `).join("")}
              </select>
            </div>
            <p class="error-text" id="adminEditRestError"></p>
            <button class="btn primary block" type="submit">Save Restaurant Details</button>
            <button class="btn ghost block" type="button" data-action="close-dialog">Cancel</button>
          </form>
        </div>
      `);
    }

    if (action === "admin-delete-restaurant") {
      if (!confirm("Are you sure you want to delete this restaurant? This will remove all its tables, menu items, and reservations.")) return;
      try {
        await Api.admin.deleteRestaurant(id);
        showBanner("Restaurant deleted successfully.", "ok");
        renderAdminPortal();
      } catch (err) {
        showError(err);
      }
    }

    if (action === "admin-open-add-user") {
      const rests = state.cachedAdminData.restaurants || [];
      openDialog(`
        <div class="modal-inner" style="text-align: left;">
          <h2 style="margin-bottom: 1rem;">Create User Account</h2>
          <form id="adminAddUserForm">
            <div class="field">
              <label for="newUserName">Full Name *</label>
              <input id="newUserName" name="name" required placeholder="User name">
            </div>
            <div class="field">
              <label for="newUserEmail">Email Address *</label>
              <input id="newUserEmail" name="email" type="email" required placeholder="user@example.com">
            </div>
            <div class="field">
              <label for="newUserPass">Password *</label>
              <input id="newUserPass" name="password" type="password" required minlength="6" placeholder="••••••••">
            </div>
            <div class="two">
              <div class="field">
                <label for="newUserRole">Role *</label>
                <select id="newUserRole" name="role">
                  <option value="customer">Customer</option>
                  <option value="restaurant">Restaurant Partner</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div class="field">
                <label for="newUserPhone">Phone Number</label>
                <input id="newUserPhone" name="phone" placeholder="+91 ...">
              </div>
            </div>
            <div class="field">
              <label for="newUserRest">Linked Restaurant (for Restaurant Partners)</label>
              <select id="newUserRest" name="restaurant_id">
                <option value="">-- None --</option>
                ${rests.map(r => `<option value="${r.id}">${esc(r.name)} (ID: ${r.id})</option>`).join("")}
              </select>
            </div>
            <p class="error-text" id="adminAddUserError"></p>
            <button class="btn primary block" type="submit">Create User</button>
            <button class="btn ghost block" type="button" data-action="close-dialog">Cancel</button>
          </form>
        </div>
      `);
    }

    if (action === "admin-open-edit-user") {
      const userId = actionBtn.dataset.id;
      const name = actionBtn.dataset.name;
      const email = actionBtn.dataset.email;
      const role = actionBtn.dataset.role;
      const phone = actionBtn.dataset.phone;
      const restId = actionBtn.dataset.rest;
      const rests = state.cachedAdminData.restaurants || [];

      openDialog(`
        <div class="modal-inner" style="text-align: left;">
          <h2 style="margin-bottom: 1rem;">Edit User #${userId}</h2>
          <form id="adminEditUserForm" data-id="${userId}">
            <div class="field">
              <label for="editUserName">Full Name *</label>
              <input id="editUserName" name="name" value="${esc(name)}" required>
            </div>
            <div class="field">
              <label for="editUserEmail">Email Address *</label>
              <input id="editUserEmail" name="email" type="email" value="${esc(email)}" required>
            </div>
            <div class="two">
              <div class="field">
                <label for="editUserRole">Role *</label>
                <select id="editUserRole" name="role">
                  <option value="customer" ${role === 'customer' ? 'selected' : ''}>Customer</option>
                  <option value="restaurant" ${role === 'restaurant' ? 'selected' : ''}>Restaurant Partner</option>
                  <option value="admin" ${role === 'admin' ? 'selected' : ''}>Administrator</option>
                </select>
              </div>
              <div class="field">
                <label for="editUserPhone">Phone Number</label>
                <input id="editUserPhone" name="phone" value="${esc(phone)}">
              </div>
            </div>
            <div class="field">
              <label for="editUserRest">Linked Restaurant</label>
              <select id="editUserRest" name="restaurant_id">
                <option value="">-- None --</option>
                ${rests.map(r => `<option value="${r.id}" ${Number(restId) === Number(r.id) ? 'selected' : ''}>${esc(r.name)} (ID: ${r.id})</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label for="editUserPass">Reset Password (leave blank to keep current)</label>
              <input id="editUserPass" name="password" type="password" minlength="6" placeholder="Leave empty to keep current">
            </div>
            <p class="error-text" id="adminEditUserError"></p>
            <button class="btn primary block" type="submit">Save User Account</button>
            <button class="btn ghost block" type="button" data-action="close-dialog">Cancel</button>
          </form>
        </div>
      `);
    }

    if (action === "admin-delete-user") {
      if (!confirm("Are you sure you want to delete this user?")) return;
      try {
        await Api.admin.deleteUser(id);
        showBanner("User deleted.", "ok");
        renderAdminPortal();
      } catch (err) {
        showError(err);
      }
    }

    // --- Booking Editing & Cancellation Actions ---
    if (action === "customer-cancel-booking") {
      const rest = actionBtn.dataset.rest || "the restaurant";
      if (!confirm(`Are you sure you want to cancel your table reservation at ${rest}?`)) return;
      try {
        await Api.cancelReservation(id);
        showBanner(`Your reservation at ${rest} has been cancelled.`, "ok");
        renderCustomerBookings();
      } catch (err) {
        showError(err);
      }
    }

    if (action === "open-customer-edit-booking") {
      const resId = actionBtn.dataset.id;
      const name = actionBtn.dataset.name;
      const phone = actionBtn.dataset.phone;
      const time = actionBtn.dataset.time;
      const rest = actionBtn.dataset.rest;

      let dtValue = time ? time.replace(" ", "T") : "";
      if (dtValue.length > 16) dtValue = dtValue.slice(0, 16);

      openDialog(`
        <div class="modal-inner" style="text-align: left;">
          <h2 style="margin-bottom: .25rem;">Edit Reservation #${resId}</h2>
          <p class="muted" style="margin-bottom: 1rem;">${esc(rest)}</p>
          <form id="customerEditBookingForm" data-id="${resId}">
            <div class="field">
              <label for="editCustName">Customer Name</label>
              <input id="editCustName" name="customer_name" value="${esc(name)}" required>
            </div>
            <div class="field">
              <label for="editCustPhone">Contact Phone</label>
              <input id="editCustPhone" name="customer_phone" value="${esc(phone)}" placeholder="+91 ...">
            </div>
            <div class="field">
              <label for="editCustTime">Arrival Time</label>
              <input id="editCustTime" name="arrival_time" type="datetime-local" value="${esc(dtValue)}" step="1800" required>
              <span class="hint">Choose a future 30-minute slot.</span>
            </div>
            <p class="error-text" id="custEditBookingError"></p>
            <button class="btn primary block" type="submit">Save Changes</button>
            <button class="btn ghost block" type="button" data-action="close-dialog">Cancel</button>
          </form>
        </div>
      `);
    }

    if (action === "open-partner-edit-booking") {
      const resId = actionBtn.dataset.id;
      const name = actionBtn.dataset.name;
      const phone = actionBtn.dataset.phone;
      const time = actionBtn.dataset.time;
      const status = actionBtn.dataset.status;

      let dtValue = time ? time.replace(" ", "T") : "";
      if (dtValue.length > 16) dtValue = dtValue.slice(0, 16);

      openDialog(`
        <div class="modal-inner" style="text-align: left;">
          <h2 style="margin-bottom: 1rem;">Edit Booking #${resId}</h2>
          <form id="partnerEditBookingForm" data-id="${resId}">
            <div class="field">
              <label for="pEditName">Customer Name</label>
              <input id="pEditName" name="customer_name" value="${esc(name)}" required>
            </div>
            <div class="field">
              <label for="pEditPhone">Customer Phone</label>
              <input id="pEditPhone" name="customer_phone" value="${esc(phone)}">
            </div>
            <div class="field">
              <label for="pEditTime">Arrival Time</label>
              <input id="pEditTime" name="arrival_time" type="datetime-local" value="${esc(dtValue)}" step="1800" required>
            </div>
            <div class="field">
              <label for="pEditStatus">Booking Status</label>
              <select id="pEditStatus" name="status">
                <option value="CONFIRMED" ${status === 'CONFIRMED' ? 'selected' : ''}>Confirmed</option>
                <option value="COMPLETED" ${status === 'COMPLETED' ? 'selected' : ''}>Completed</option>
                <option value="CANCELLED" ${status === 'CANCELLED' ? 'selected' : ''}>Cancelled</option>
              </select>
            </div>
            <p class="error-text" id="partnerEditBookingError"></p>
            <button class="btn primary block" type="submit">Save Booking</button>
            <button class="btn ghost block" type="button" data-action="close-dialog">Cancel</button>
          </form>
        </div>
      `);
    }

    if (action === "partner-delete-booking") {
      if (!confirm("Are you sure you want to permanently delete this reservation record?")) return;
      try {
        await Api.partner.deleteReservation(id, state.partnerActiveRestId);
        showBanner("Reservation deleted.", "ok");
        if (location.hash === "#admin") renderAdminPortal();
        else renderRestaurantDashboard();
      } catch (err) {
        showError(err);
      }
    }
  });

  document.addEventListener("change", async e => {
    if (e.target.id === "arrivalTime") {
      state.arrivalTime = e.target.value;
      loadTables();
      e.target.blur();
    }

    if (e.target.id === "adminPartnerSwitch") {
      state.partnerActiveRestId = parseInt(e.target.value, 10);
      renderRestaurantDashboard();
    }

    if (e.target.dataset.action === "update-booking-status") {
      const resId = e.target.dataset.id;
      const status = e.target.value;
      try {
        await Api.partner.updateReservationStatus(resId, status, state.partnerActiveRestId);
        showBanner(`Booking #${resId} updated to ${status}.`, "ok");
      } catch (err) {
        showError(err);
      }
    }
  });

  document.addEventListener("submit", async e => {
    const form = e.target;

    // 1. Checkout Form
    if (form.id === "checkoutForm") {
      e.preventDefault();
      submitCheckout(form);
    }

    // 2. Sign In Form
    if (form.id === "loginForm") {
      e.preventDefault();
      const errEl = $("#loginError", form);
      const email = form.email.value.trim();
      const password = form.password.value;
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Signing in...");

      try {
        const res = await Api.login(email, password);
        state.currentUser = res.user;
        renderNavAuth();
        closeDialog();
        showBanner(`Signed in as ${res.user.name}!`, "ok");
        if (res.user.role === "admin") location.hash = "#admin";
        else if (res.user.role === "restaurant") location.hash = "#dashboard";
        else handleRoute();
      } catch (err) {
        errEl.textContent = err.message || "Invalid credentials.";
        setLoading(btn, false);
      }
    }

    // 3. Customer Sign Up Form
    if (form.id === "customerRegisterForm") {
      e.preventDefault();
      const errEl = $("#custRegError", form);
      const name = form.name.value.trim();
      const email = form.email.value.trim();
      const phone = form.phone.value.trim();
      const password = form.password.value;
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Creating account...");

      try {
        const res = await Api.register({ name, email, password, phone, role: "customer" });
        state.currentUser = res.user;
        renderNavAuth();
        closeDialog();
        showBanner(`Welcome to ${CONFIG.APP_NAME}, ${res.user.name}!`, "ok");
        handleRoute();
      } catch (err) {
        errEl.textContent = err.message || "Failed to create account.";
        setLoading(btn, false);
      }
    }

    // 4. Restaurant Partner Sign Up Form
    if (form.id === "partnerRegisterForm") {
      e.preventDefault();
      const errEl = $("#partnerRegError", form);
      const name = form.name.value.trim();
      const email = form.email.value.trim();
      const password = form.password.value;
      const restaurantName = form.restaurantName.value.trim();
      const address = form.address.value.trim();
      const openingTime = form.openingTime.value;
      const closingTime = form.closingTime.value;
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Registering restaurant...");

      try {
        const res = await Api.register({
          name,
          email,
          password,
          role: "restaurant",
          restaurantName,
          address,
          openingTime,
          closingTime,
        });
        state.currentUser = res.user;
        renderNavAuth();
        closeDialog();
        showBanner(`Restaurant '${restaurantName}' registered successfully!`, "ok");
        location.hash = "#dashboard";
      } catch (err) {
        errEl.textContent = err.message || "Registration failed.";
        setLoading(btn, false);
      }
    }

    // 5. Add Table Form
    if (form.id === "addTableForm") {
      e.preventDefault();
      const errEl = $("#addTableError", form);
      const table_number = form.table_number.value.trim();
      const capacity = form.capacity.value;
      const pos_x = form.pos_x.value;
      const pos_y = form.pos_y.value;
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Adding table...");

      try {
        await Api.partner.addTable({ table_number, capacity, pos_x, pos_y }, state.partnerActiveRestId);
        closeDialog();
        showBanner(`Table ${table_number} added.`, "ok");
        renderRestaurantDashboard();
      } catch (err) {
        errEl.textContent = err.message || "Failed to add table.";
        setLoading(btn, false);
      }
    }

    // 6. Edit Table Form
    if (form.id === "editTableForm") {
      e.preventDefault();
      const tableId = form.dataset.id;
      const errEl = $("#editTableError", form);
      const table_number = form.table_number.value.trim();
      const capacity = form.capacity.value;
      const pos_x = form.pos_x.value;
      const pos_y = form.pos_y.value;
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Saving...");

      try {
        await Api.partner.updateTable(tableId, { table_number, capacity, pos_x, pos_y }, state.partnerActiveRestId);
        closeDialog();
        showBanner("Table updated.", "ok");
        renderRestaurantDashboard();
      } catch (err) {
        errEl.textContent = err.message || "Failed to update table.";
        setLoading(btn, false);
      }
    }

    // 7. Add Dish Form
    if (form.id === "addDishForm") {
      e.preventDefault();
      const errEl = $("#addDishError", form);
      const name = form.name.value.trim();
      const price = form.price.value;
      const category = form.category.value.trim();
      const description = form.description.value.trim();
      const image_url = form.image_url.value.trim();
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Adding dish...");

      try {
        await Api.partner.addMenuItem({ name, price, category, description, image_url }, state.partnerActiveRestId);
        closeDialog();
        showBanner(`Added '${name}' to menu.`, "ok");
        renderRestaurantDashboard();
      } catch (err) {
        errEl.textContent = err.message || "Failed to add dish.";
        setLoading(btn, false);
      }
    }

    // 8. Edit Dish Form
    if (form.id === "editDishForm") {
      e.preventDefault();
      const dishId = form.dataset.id;
      const errEl = $("#editDishError", form);
      const name = form.name.value.trim();
      const price = form.price.value;
      const category = form.category.value.trim();
      const description = form.description.value.trim();
      const image_url = form.image_url.value.trim();
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Saving...");

      try {
        await Api.partner.updateMenuItem(dishId, { name, price, category, description, image_url }, state.partnerActiveRestId);
        closeDialog();
        showBanner("Dish updated.", "ok");
        renderRestaurantDashboard();
      } catch (err) {
        errEl.textContent = err.message || "Failed to update dish.";
        setLoading(btn, false);
      }
    }

    // 9. Partner Profile Form
    if (form.id === "partnerProfileForm") {
      e.preventDefault();
      const name = form.name.value.trim();
      const address = form.address.value.trim();
      const lat = form.lat.value;
      const lng = form.lng.value;
      const opening_time = form.opening_time.value;
      const closing_time = form.closing_time.value;
      const image_url = form.image_url.value.trim();
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Saving changes...");

      try {
        await Api.partner.updateDetails({ name, address, lat, lng, opening_time, closing_time, image_url }, state.partnerActiveRestId);
        showBanner("Restaurant profile updated successfully.", "ok");
        renderRestaurantDashboard();
      } catch (err) {
        showError(err);
        setLoading(btn, false);
      }
    }

    // 10. Admin Add Restaurant Form
    if (form.id === "adminAddRestForm") {
      e.preventDefault();
      const errEl = $("#adminAddRestError", form);
      const name = form.name.value.trim();
      const address = form.address.value.trim();
      const lat = form.lat.value;
      const lng = form.lng.value;
      const opening_time = form.opening_time.value;
      const closing_time = form.closing_time.value;
      const image_url = form.image_url.value.trim();
      const owner_id = form.owner_id.value || null;
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Creating...");

      try {
        await Api.admin.createRestaurant({ name, address, lat, lng, opening_time, closing_time, image_url, owner_id });
        closeDialog();
        showBanner(`Restaurant '${name}' created!`, "ok");
        renderAdminPortal();
      } catch (err) {
        errEl.textContent = err.message || "Failed to create restaurant.";
        setLoading(btn, false);
      }
    }

    // 11. Admin Edit Restaurant Form
    if (form.id === "adminEditRestForm") {
      e.preventDefault();
      const restId = form.dataset.id;
      const errEl = $("#adminEditRestError", form);
      const name = form.name.value.trim();
      const address = form.address.value.trim();
      const lat = form.lat.value;
      const lng = form.lng.value;
      const opening_time = form.opening_time.value;
      const closing_time = form.closing_time.value;
      const image_url = form.image_url.value.trim();
      const owner_id = form.owner_id.value || null;
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Saving...");

      try {
        await Api.admin.updateRestaurant(restId, { name, address, lat, lng, opening_time, closing_time, image_url, owner_id });
        closeDialog();
        showBanner("Restaurant updated.", "ok");
        renderAdminPortal();
      } catch (err) {
        errEl.textContent = err.message || "Failed to update restaurant.";
        setLoading(btn, false);
      }
    }

    // 12. Admin Add User Form
    if (form.id === "adminAddUserForm") {
      e.preventDefault();
      const errEl = $("#adminAddUserError", form);
      const name = form.name.value.trim();
      const email = form.email.value.trim();
      const password = form.password.value;
      const role = form.role.value;
      const phone = form.phone.value.trim();
      const restaurant_id = form.restaurant_id.value || null;
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Creating user...");

      try {
        await Api.admin.createUser({ name, email, password, role, phone, restaurant_id });
        closeDialog();
        showBanner(`User '${name}' created successfully.`, "ok");
        renderAdminPortal();
      } catch (err) {
        errEl.textContent = err.message || "Failed to create user.";
        setLoading(btn, false);
      }
    }

    // 13. Customer Edit Booking Form
    if (form.id === "customerEditBookingForm") {
      e.preventDefault();
      const resId = form.dataset.id;
      const errEl = $("#custEditBookingError", form);
      const customer_name = form.customer_name.value.trim();
      const customer_phone = form.customer_phone.value.trim();
      const arrival_time = form.arrival_time.value;
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Saving...");

      try {
        await Api.updateReservation(resId, { customer_name, customer_phone, arrival_time });
        closeDialog();
        showBanner("Booking updated successfully!", "ok");
        renderCustomerBookings();
      } catch (err) {
        errEl.textContent = err.message || "Failed to update booking.";
        setLoading(btn, false);
      }
    }

    // 14. Partner Edit Booking Form
    if (form.id === "partnerEditBookingForm") {
      e.preventDefault();
      const resId = form.dataset.id;
      const errEl = $("#partnerEditBookingError", form);
      const customer_name = form.customer_name.value.trim();
      const customer_phone = form.customer_phone.value.trim();
      const arrival_time = form.arrival_time.value;
      const status = form.status.value;
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Saving...");

      try {
        await Api.partner.updateReservation(resId, { customer_name, customer_phone, arrival_time, status }, state.partnerActiveRestId);
        closeDialog();
        showBanner(`Booking #${resId} updated.`, "ok");
        if (location.hash === "#admin") renderAdminPortal();
        else renderRestaurantDashboard();
      } catch (err) {
        errEl.textContent = err.message || "Failed to update booking.";
        setLoading(btn, false);
      }
    }

    // 15. Admin Edit User Form
    if (form.id === "adminEditUserForm") {
      e.preventDefault();
      const userId = form.dataset.id;
      const errEl = $("#adminEditUserError", form);
      const name = form.name.value.trim();
      const email = form.email.value.trim();
      const role = form.role.value;
      const phone = form.phone.value.trim();
      const restaurant_id = form.restaurant_id.value || null;
      const password = form.password.value;
      const btn = $("button[type=submit]", form);
      setLoading(btn, true, "Saving user...");

      try {
        await Api.admin.updateUser(userId, { name, email, role, phone, restaurant_id, password: password || undefined });
        closeDialog();
        showBanner("User updated successfully.", "ok");
        renderAdminPortal();
      } catch (err) {
        errEl.textContent = err.message || "Failed to update user.";
        setLoading(btn, false);
      }
    }
  });

  // ==========================================================================
  // INITIALIZATION
  // ==========================================================================

  renderNavAuth();
  checkAuthSession();
  loadRestaurants();
})();

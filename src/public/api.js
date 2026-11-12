/* ==========================================================================
   api.js - Centralized Frontend API Service with JWT Auth & Role Support
   ========================================================================== */

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const AuthStore = {
  TOKEN_KEY: "tablemate_jwt_token",
  USER_KEY: "tablemate_user_data",

  getToken() {
    return localStorage.getItem(this.TOKEN_KEY);
  },

  setToken(token) {
    if (token) {
      localStorage.setItem(this.TOKEN_KEY, token);
    } else {
      localStorage.removeItem(this.TOKEN_KEY);
    }
  },

  getUser() {
    try {
      const data = localStorage.getItem(this.USER_KEY);
      return data ? JSON.parse(data) : null;
    } catch (_) {
      return null;
    }
  },

  setUser(user) {
    if (user) {
      localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(this.USER_KEY);
    }
  },

  clear() {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
  },

  isAuthenticated() {
    return !!this.getToken();
  },

  hasRole(role) {
    const user = this.getUser();
    return user && user.role === role;
  }
};

/**
  Generic HTTP request wrapper with Bearer token header
 */
async function request(path, { method = "GET", body } = {}) {
  let res;
  const baseUrl = typeof CONFIG !== "undefined" && CONFIG.API_BASE ? CONFIG.API_BASE : "";

  const headers = {};
  if (body) {
    headers["Content-Type"] = "application/json";
  }

  const token = AuthStore.getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    res = await fetch(baseUrl + path, {
      method,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (_) {
    throw new ApiError(
      "Cannot reach the server. Check that the backend is running.",
      0
    );
  }

  let data = null;
  try {
    data = await res.json();
  } catch (_) {
    /* Empty or non-JSON response body */
  }

  if (!res.ok) {
    const errorMsg =
      (data && (data.error || data.message)) ||
      `Request failed with status ${res.status}.`;
    throw new ApiError(errorMsg, res.status);
  }

  return data;
}

/**
  Global API Object
 */
const Api = {
  // Auth Store exposure
  authStore: AuthStore,

  // --- Auth APIs ---
  login: async (email, password) => {
    const res = await request("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    if (res.token) {
      AuthStore.setToken(res.token);
      AuthStore.setUser(res.user);
    }
    return res;
  },

  register: async (payload) => {
    const res = await request("/api/auth/register", {
      method: "POST",
      body: payload,
    });
    if (res.token) {
      AuthStore.setToken(res.token);
      AuthStore.setUser(res.user);
    }
    return res;
  },

  me: async () => {
    const res = await request("/api/auth/me");
    if (res.user) {
      AuthStore.setUser(res.user);
    }
    return res.user;
  },

  updateProfile: (payload) =>
    request("/api/auth/profile", {
      method: "PUT",
      body: payload,
    }),

  logout: () => {
    AuthStore.clear();
  },

  // --- Public Discovery & Booking APIs ---
  nearby: (lat, lng) =>
    request(`/api/restaurants/nearby?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`),

  restaurant: (id) =>
    request(`/api/restaurants/${encodeURIComponent(id)}`),

  menu: (restaurantId) =>
    request(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu`),

  tables: (restaurantId, arrivalTime) =>
    request(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/tables?arrivalTime=${encodeURIComponent(arrivalTime || "")}`
    ),

  checkout: (payload) =>
    request("/api/checkout", {
      method: "POST",
      body: payload,
    }),

  registerRestaurant: (payload) =>
    request("/api/partners/register", {
      method: "POST",
      body: payload,
    }),

  // --- Customer APIs ---
  myReservations: () =>
    request("/api/customer/reservations"),

  cancelReservation: (id) =>
    request(`/api/customer/reservations/${encodeURIComponent(id)}/cancel`, {
      method: "PATCH",
    }),

  updateReservation: (id, payload) =>
    request(`/api/customer/reservations/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: payload,
    }),

  // --- Restaurant Partner APIs ---
  partner: {
    getMyRestaurant: (restaurantId) => {
      const q = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
      return request(`/api/partner/my-restaurant${q}`);
    },
    updateDetails: (payload, restaurantId) => {
      const q = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
      return request(`/api/partner/my-restaurant${q}`, {
        method: "PUT",
        body: payload,
      });
    },
    addTable: (payload, restaurantId) => {
      const q = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
      return request(`/api/partner/tables${q}`, {
        method: "POST",
        body: payload,
      });
    },
    updateTable: (id, payload, restaurantId) => {
      const q = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
      return request(`/api/partner/tables/${encodeURIComponent(id)}${q}`, {
        method: "PUT",
        body: payload,
      });
    },
    deleteTable: (id, restaurantId) => {
      const q = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
      return request(`/api/partner/tables/${encodeURIComponent(id)}${q}`, {
        method: "DELETE",
      });
    },
    addMenuItem: (payload, restaurantId) => {
      const q = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
      return request(`/api/partner/menu${q}`, {
        method: "POST",
        body: payload,
      });
    },
    updateMenuItem: (id, payload, restaurantId) => {
      const q = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
      return request(`/api/partner/menu/${encodeURIComponent(id)}${q}`, {
        method: "PUT",
        body: payload,
      });
    },
    deleteMenuItem: (id, restaurantId) => {
      const q = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
      return request(`/api/partner/menu/${encodeURIComponent(id)}${q}`, {
        method: "DELETE",
      });
    },
    updateReservationStatus: (id, status, restaurantId) => {
      const q = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
      return request(`/api/partner/reservations/${encodeURIComponent(id)}${q}`, {
        method: "PATCH",
        body: { status },
      });
    },
    updateReservation: (id, payload, restaurantId) => {
      const q = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
      return request(`/api/partner/reservations/${encodeURIComponent(id)}${q}`, {
        method: "PUT",
        body: payload,
      });
    },
    deleteReservation: (id, restaurantId) => {
      const q = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : "";
      return request(`/api/partner/reservations/${encodeURIComponent(id)}${q}`, {
        method: "DELETE",
      });
    },
  },

  // --- Admin APIs ---
  admin: {
    overview: () =>
      request("/api/admin/overview"),
    getRestaurants: () =>
      request("/api/admin/restaurants"),
    createRestaurant: (payload) =>
      request("/api/admin/restaurants", {
        method: "POST",
        body: payload,
      }),
    updateRestaurant: (id, payload) =>
      request(`/api/admin/restaurants/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: payload,
      }),
    deleteRestaurant: (id) =>
      request(`/api/admin/restaurants/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
    getUsers: () =>
      request("/api/admin/users"),
    createUser: (payload) =>
      request("/api/admin/users", {
        method: "POST",
        body: payload,
      }),
    updateUser: (id, payload) =>
      request(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: payload,
      }),
    deleteUser: (id) =>
      request(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
    getReservations: () =>
      request("/api/admin/reservations"),
  },
};

// Expose Api globally on window
window.Api = Api;
window.ApiError = ApiError;
window.AuthStore = AuthStore;

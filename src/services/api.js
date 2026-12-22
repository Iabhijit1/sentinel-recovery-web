import axios from "axios";

const BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "https://sentinel-advertising-backend.vercel.app";

const api = axios.create({
  baseURL: `${BASE_URL}/api`,
  headers: {
    "Content-Type": "application/json",
  },
});

// Automatically attach JWT token to every protected request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("sentinel_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle expired/invalid tokens globally (including Single Sign-In invalidation)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || "";
    const serverMsg = (error.response?.data?.message || "").toLowerCase();

    const isLoginRequest = requestUrl.includes("/auth/login");
    const isWrongCurrentPassword =
      requestUrl.includes("/auth/change-password") &&
      !serverMsg.includes("token") &&
      !serverMsg.includes("expired") &&
      !serverMsg.includes("session");

    if (status === 401 && !isLoginRequest && !isWrongCurrentPassword) {
      localStorage.removeItem("sentinel_token");
      localStorage.removeItem("sentinel_user");
      if (window.location.pathname !== "/login") {
        window.location.href = "/login?reason=session_expired";
      }
    }
    return Promise.reject(error);
  }
);

// ==================== 1. AUTHENTICATION APIs ====================
export const authAPI = {
  register: (data) => api.post("/auth/register", data), // { name, email, password, role? }
  login: (data) => api.post("/auth/login", data),       // { email, password }
  logout: () => api.post("/auth/logout"),               // Invalidates all active tokens
  getMe: () => api.get("/auth/me"),
  changePassword: (data) => api.patch("/auth/change-password", data), // { current_password, new_password, confirm_new_password }
};

// ==================== 2. CUSTOMER APIs ====================
export const customerAPI = {
  create: (data) => api.post("/customers/create", data),            // { customer_name, contact_person_name, email, phone_number }
  search: (params) => api.get("/customers/search", { params }),     // { q, status, page, limit }
  update: (id, data) => api.patch(`/customers/update/${id}`, data), // { customer_name?, contact_person_name?, email?, phone_number? }
};

// ==================== 3. BILL APIs ====================
export const billAPI = {
  create: (data) => api.post("/bills/create", data),            // { customer_id, bill_number, bill_date, amount, remarks }
  search: (params) => api.get("/bills/search", { params }),     // { q, status, customer_id, date_from, date_to, min_amount, max_amount, page, limit }
  getSummary: () => api.get("/bills/summary"),                  // Overall KPI summary for Dashboard
  getByCustomer: (customerId, params = {}) =>
    api.get("/bills/search", { params: { customer_id: customerId, ...params } }),
  update: (id, data) => api.patch(`/bills/update/${id}`, data), // { bill_number?, bill_date?, amount?, remarks? }
};

// ==================== 4. PAYMENT APIs ====================
export const paymentAPI = {
  add: (billId, data) => api.post(`/payments/bill/${billId}`, data), // { payment_date, amount, payment_mode?, bank_name?, payment_reference_id?, remarks? }
  listByBill: (billId) => api.get(`/payments/bill/${billId}`),
  update: (paymentId, data) => api.patch(`/payments/update/${paymentId}`, data),
  searchByReference: (referenceId) =>
    api.get(`/payments/reference/${encodeURIComponent(referenceId.trim())}`),
};

// ==================== 5. BILL VISIT APIs ====================
export const visitAPI = {
  create: (billId, data) => api.post(`/visits/bill/${billId}`, data), // { visitor_person_name, visit_date, remarks? }
  listByBill: (billId) => api.get(`/visits/bill/${billId}`),
  update: (visitId, data) => api.patch(`/visits/${visitId}`, data),   // { visitor_person_name?, visit_date?, remarks? }
};

// ==================== 6. BILL DOCUMENT APIs ====================
export const documentAPI = {
  upload: (billId, formData) =>
    api.post(`/documents/bills/${billId}`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
  listByBill: (billId) => api.get(`/documents/bills/${billId}`),
  getSignedUrl: (documentId) => api.get(`/documents/url/${documentId}`),
  update: (documentId, formData) =>
    api.patch(`/documents/update/${documentId}`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
};

// ==================== 7. ADMIN-ONLY USER MANAGEMENT APIs ====================
export const userAPI = {
  getAll: () => api.get("/users"),
  update: (userId, data) => api.patch(`/users/${userId}`, data), // { name, email, phone_number, role, password }
  activate: (userId) => api.patch(`/users/activate/${userId}/`),
  deactivate: (userId) => api.patch(`/users/deactivate/${userId}/`),
};

export default api;

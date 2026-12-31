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
  register: (data) => api.post("/auth/register", data),
  login: (data) => api.post("/auth/login", data),
  logout: () => api.post("/auth/logout"),
  getMe: () => api.get("/auth/me"),
  changePassword: (data) => api.patch("/auth/change-password", data),
};

// ==================== 2. CUSTOMER APIs ====================
export const customerAPI = {
  create: (data) => api.post("/customers/create", data),
  search: (params) => api.get("/customers/search", { params }),
  update: (id, data) => api.patch(`/customers/update/${id}`, data),
  exportLedger: (customerId, params = {}) =>
    api.get(`/customers/${customerId}/ledger`, {
      params,
      responseType: "blob",
    }),
};

// ==================== 3. BILL APIs ====================
export const billAPI = {
  create: (data) => api.post("/bills/create", data),
  search: (params) => api.get("/bills/search", { params }),
  getSummary: () => api.get("/bills/summary"),
  getByCustomer: (customerId, params = {}) =>
    api.get("/bills/search", { params: { customer_id: customerId, ...params } }),
  update: (id, data) => api.patch(`/bills/update/${id}`, data),
};

// ==================== 4. PAYMENT APIs ====================
export const paymentAPI = {
  add: (billId, data) => api.post(`/payments/bill/${billId}`, data),
  listByBill: (billId) => api.get(`/payments/bill/${billId}`),
  update: (paymentId, data) => api.patch(`/payments/update/${paymentId}`, data),
  searchByReference: (referenceId) =>
    api.get(`/payments/reference/${encodeURIComponent(referenceId.trim())}`),
};

// ==================== 4B. UNVERIFIED PAYMENT APIs ====================
export const unverifiedPaymentAPI = {
  listAll: (params = {}) => api.get("/unverified-payments/", { params }),
  create: (customerId, data) =>
    api.post(`/unverified-payments/customer/${customerId}`, data),
  listByCustomer: (customerId) =>
    api.get(`/unverified-payments/customer/${customerId}`),
  update: (id, data) =>
    api.patch(`/unverified-payments/payments/${id}`, data),
  remove: (id) =>
    api.delete(`/unverified-payments/payments/${id}`),
};

// ==================== 5. BILL VISIT APIs ====================
export const visitAPI = {
  create: (billId, data) => api.post(`/visits/bill/${billId}`, data),
  listByBill: (billId) => api.get(`/visits/bill/${billId}`),
  update: (visitId, data) => api.patch(`/visits/${visitId}`, data),
};

// ==================== 6. BILL DOCUMENT APIs ====================
export const documentAPI = {
  upload: (billId, formData) =>
    api.post(`/documents/bills/${billId}`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
  listByBill: (billId) => api.get(`/documents/bills/${billId}`),
  getSignedUrl: (documentId) => api.get(`/documents/url/${documentId}`),
  getSignedUrlByS3Key: (s3_key) =>
  api.get("/documents/url_by_s3_key", { params: { s3_key } }),

  update: (documentId, formData) =>
    api.patch(`/documents/update/${documentId}`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
};


// ==================== 6B. VISIT DOCUMENT APIs ====================
export const visitDocumentAPI = {
  upload: (visitId, formData) =>
    api.post(`/visit-documents/visit/${visitId}`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
  listByVisit: (visitId) => api.get(`/visit-documents/visit/${visitId}`),
  getSignedUrl: (id) => api.get(`/visit-documents/url/${id}`),
  update: (id, formData) =>
    api.patch(`/visit-documents/update/${id}`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
};


// ==================== 7. ADMIN-ONLY USER MANAGEMENT APIs ====================
export const userAPI = {
  getAll: () => api.get("/users"),
  update: (userId, data) => api.patch(`/users/${userId}`, data),
  activate: (userId) => api.patch(`/users/activate/${userId}/`),
  deactivate: (userId) => api.patch(`/users/deactivate/${userId}/`),
};

// ==================== 8. ACTIVITY LOG APIs (ADMIN) ====================
export const activityLogAPI = {
  getByRecord: (entityType, entityId) =>
    api.get(`/activity-logs/${entityType}/${entityId}`),
  getAll: (params) => api.get("/activity-logs/all", { params }),
};

// ==================== 9. SOFT DELETE & RESTORE APIs (ADMIN) ====================
export const adminRecordAPI = {
  softDelete: (entityType, entityId) =>
    api.patch(`/admin/records/${entityType}/${entityId}/delete`),
  getDeleted: (params) => api.get("/admin/records/deleted", { params }),
  getDeletedByBill: (params) =>
    api.get("/admin/records/deleted/bill", { params }), // { billNo, page, limit }
  restore: (entityType, entityId) =>
    api.patch(`/admin/records/${entityType}/${entityId}/restore`),
};

// ==================== 10. LOCATION (STATES & DISTRICTS) APIs ====================
export const locationAPI = {
  getStates: () => api.get("/locations"),
  getDistricts: (state) => api.get("/locations", { params: { state } }),
};


export default api;
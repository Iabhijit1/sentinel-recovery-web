import React, { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Search,
  UserPlus,
  Building2,
  Phone,
  Mail,
  User,
  AlertCircle,
  CheckCircle2,
  X,
  ArrowLeft,
  Eye,
  FileText,
  FilePlus,
  Upload,
  ExternalLink,
  Loader2,
  Calendar,
  IndianRupee,
  MessageSquare,
  Pencil,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Plus,
  Landmark,
  Hash,
  MapPin,
  Paperclip,
  Trash2,
  History,
  FileSpreadsheet,
  Download,
} from "lucide-react";
import {
  customerAPI,
  billAPI,
  documentAPI,
  paymentAPI,
  unverifiedPaymentAPI,
  visitAPI,
  visitDocumentAPI,
  adminRecordAPI,
  locationAPI,
} from "../services/api";
import { useAuth } from "../context/AuthContext";
import RecordHistoryModal from "../components/RecordHistoryModal";

const PAYMENT_MODES = [
  "NEFT",
  "RTGS",
  "IMPS",
  "UPI",
  "Cheque",
  "Cash",
  "Demand Draft",
  "Bank Transfer",
];

const PAGE_LIMIT_OPTIONS = [10, 25, 50, 75, 100];

const VISIT_DOC_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const VISIT_DOC_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx";
const VISIT_DOC_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const formatFileSize = (bytes) => {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return "";
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
};

const EMPTY_ADDRESS = {
  address_line1: "",
  address_line2: "",
  town: "",
  district: "",
  state: "",
  pincode: "",
  country: "India",
};

const parseCustomerAddress = (rawAddr) => {
  if (!rawAddr) return { ...EMPTY_ADDRESS };
  let obj = rawAddr;
  if (typeof rawAddr === "string") {
    try {
      obj = JSON.parse(rawAddr);
    } catch {
      return { ...EMPTY_ADDRESS, address_line1: rawAddr };
    }
  }
  if (!obj || typeof obj !== "object") return { ...EMPTY_ADDRESS };
  return {
    address_line1: obj.address_line1 || "",
    address_line2: obj.address_line2 || "",
    town: obj.town || obj.city || "",
    district: obj.district || "",
    state: obj.state || "",
    pincode: obj.pincode || "",
    country: obj.country || "India",
  };
};

const buildAddressPayload = (addr, { skipIfOnlyDefaultState = false } = {}) => {
  const cleaned = {
    address_line1: (addr?.address_line1 || "").trim(),
    address_line2: (addr?.address_line2 || "").trim(),
    town: (addr?.town || "").trim(),
    district: (addr?.district || "").trim(),
    state: (addr?.state || "").trim(),
    pincode: (addr?.pincode || "").trim(),
  };

  const hasNonStateFields = Boolean(
    cleaned.address_line1 ||
      cleaned.address_line2 ||
      cleaned.town ||
      cleaned.district ||
      cleaned.pincode
  );

  // Keep optional address null when only the pre-selected "Assam" default is present
  if (skipIfOnlyDefaultState && !hasNonStateFields && cleaned.state === "Assam") {
    return null;
  }

  const hasAnyVisibleValue = hasNonStateFields || Boolean(cleaned.state);
  if (!hasAnyVisibleValue) {
    return null;
  }

  return {
    ...cleaned,
    country: (addr?.country || "").trim() || "India",
  };
};

const formatAddressLines = (rawAddr) => {
  if (!rawAddr) return [];
  const a = parseCustomerAddress(rawAddr);
  const hasVisibleFields = Boolean(
    a.address_line1 ||
      a.address_line2 ||
      a.town ||
      a.district ||
      a.state ||
      a.pincode
  );
  if (!hasVisibleFields) return [];

  const line1 = [a.address_line1, a.address_line2].filter(Boolean).join(", ");
  const townDistrictState = [a.town, a.district, a.state]
    .filter(Boolean)
    .join(", ");
  const locationPin =
    townDistrictState && a.pincode
      ? `${townDistrictState} - ${a.pincode}`
      : townDistrictState || a.pincode;
  const line2 = [locationPin, a.country].filter(Boolean).join(", ");
  return [line1, line2].filter(Boolean);
};


const formatShortAddress = (rawAddr) => {
  const a = parseCustomerAddress(rawAddr);
  return [a.town, a.district].filter(Boolean).join(", ");
};

const getTodayLocalDate = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function Customers() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [deletingKey, setDeletingKey] = useState(null);
  const [historyModal, setHistoryModal] = useState({
    isOpen: false,
    entityType: "",
    entityId: null,
    title: "",
  });
  const todayDate = getTodayLocalDate();
  const [customers, setCustomers] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterState, setFilterState] = useState("");
  const [filterDistrict, setFilterDistrict] = useState("");
  const [filterTown, setFilterTown] = useState("");
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [pageLimit, setPageLimit] = useState(10);

  // Customer Bills Pagination State (2nd Page - Server Side)
  const [customerBillsPagination, setCustomerBillsPagination] = useState({
    total: 0,
    page: 1,
    totalPages: 1,
  });
  const [customerBillsLimit, setCustomerBillsLimit] = useState(10);
  const [customerBillsSortBy, setCustomerBillsSortBy] = useState("bill_date");

  // Add Customer Modal State
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    customer_name: "",
    contact_person_name: "",
    email: "",
    phone_number: "",
    gst_number: "",
    address: { ...EMPTY_ADDRESS, state: "Assam" },
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Edit Customer Modal State
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [editCustomerForm, setEditCustomerForm] = useState({
    customer_name: "",
    contact_person_name: "",
    email: "",
    phone_number: "",
    gst_number: "",
    address: { ...EMPTY_ADDRESS },
  });
  const [updatingCustomer, setUpdatingCustomer] = useState(false);
  const [editCustomerError, setEditCustomerError] = useState("");

  // Indian States & Districts Lookup State
  const [statesList, setStatesList] = useState([]);
  const [loadingStates, setLoadingStates] = useState(false);
  const [districtsCache, setDistrictsCache] = useState({});
  const [loadingDistrictsState, setLoadingDistrictsState] = useState("");
  const [locationError, setLocationError] = useState("");

  // Export Customer Ledger (Excel) Modal State
  const [ledgerCustomer, setLedgerCustomer] = useState(null);
  const [ledgerFilters, setLedgerFilters] = useState({
    status: "all",
    date_from: "",
    date_to: "",
  });
  const [exportingLedger, setExportingLedger] = useState(false);
  const [ledgerError, setLedgerError] = useState("");

  // Selected Customer Detail & Bill Detail Page State
  const [viewingCustomer, setViewingCustomer] = useState(null);
  const [customerBills, setCustomerBills] = useState([]);
  const [selectedBill, setSelectedBill] = useState(null);
  const [activeBillTab, setActiveBillTab] = useState("payments");
  const [loadingCustomerBills, setLoadingCustomerBills] = useState(false);
  const [customerUnverifiedPayments, setCustomerUnverifiedPayments] = useState([]);
  const [loadingCustomerUnverified, setLoadingCustomerUnverified] = useState(false);
  const [detailSuccessMsg, setDetailSuccessMsg] = useState("");

  // Create Bill (Optional) Modal State (no received field)
  const [showCreateBillModal, setShowCreateBillModal] = useState(false);
  const [newBillForm, setNewBillForm] = useState({
    bill_number: "",
    bill_date: todayDate,
    amount: "",
    remarks: "",
  });
  const [newBillFile, setNewBillFile] = useState(null);
  const [newBillDocName, setNewBillDocName] = useState("");
  const [newBillDocDate, setNewBillDocDate] = useState(todayDate);
  const [creatingBill, setCreatingBill] = useState(false);
  const [billModalError, setBillModalError] = useState("");

  // Edit Bill Modal State (no received field)
  const [editingBill, setEditingBill] = useState(null);
  const [editBillForm, setEditBillForm] = useState({
    bill_number: "",
    bill_date: "",
    amount: "",
    remarks: "",
  });
  const [updatingBill, setUpdatingBill] = useState(false);
  const [editBillError, setEditBillError] = useState("");

  // Payment History & Add/Edit Payment Modal State
  const [payments, setPayments] = useState([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentSuccess, setPaymentSuccess] = useState("");

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    payment_date: todayDate,
    amount: "",
    payment_mode: "NEFT",
    bank_name: "",
    payment_reference_id: "",
    remarks: "",
  });
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentModalError, setPaymentModalError] = useState("");

  // Bill Visits & Add/Edit Visit Modal State
  const [visits, setVisits] = useState([]);
  const [loadingVisits, setLoadingVisits] = useState(false);
  const [visitError, setVisitError] = useState("");
  const [visitSuccess, setVisitSuccess] = useState("");

  const [showVisitModal, setShowVisitModal] = useState(false);
  const [editingVisit, setEditingVisit] = useState(null);
  const [visitForm, setVisitForm] = useState({
    visitor_person_name: "",
    visit_date: todayDate,
    meet_with: "",
    designation: "",
    contact_number: "",
    remarks: "",
    remarks_2: "",
  });
  const [savingVisit, setSavingVisit] = useState(false);
  const [visitModalError, setVisitModalError] = useState("");

  // Visit Documents (AWS S3) Modal State
  const [activeVisitForDocs, setActiveVisitForDocs] = useState(null);
  const [visitDocs, setVisitDocs] = useState([]);
  const [loadingVisitDocs, setLoadingVisitDocs] = useState(false);
  const [visitDocFile, setVisitDocFile] = useState(null);
  const [visitDocName, setVisitDocName] = useState("");
  const [visitDocDate, setVisitDocDate] = useState(todayDate);
  const [uploadingVisitDoc, setUploadingVisitDoc] = useState(false);
  const [visitDocError, setVisitDocError] = useState("");
  const [visitDocSuccess, setVisitDocSuccess] = useState("");
  const [openingVisitDocId, setOpeningVisitDocId] = useState(null);

  // Edit Visit Document Modal State
  const [editingVisitDoc, setEditingVisitDoc] = useState(null);
  const [editVisitDocForm, setEditVisitDocForm] = useState({
    document_name: "",
    document_date: "",
  });
  const [editVisitDocFile, setEditVisitDocFile] = useState(null);
  const [updatingVisitDoc, setUpdatingVisitDoc] = useState(false);
  const [editVisitDocError, setEditVisitDocError] = useState("");

  // S3 Document State
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [docName, setDocName] = useState("");
  const [docDate, setDocDate] = useState(todayDate);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docError, setDocError] = useState("");
  const [docSuccess, setDocSuccess] = useState("");
  const [openingDocId, setOpeningDocId] = useState(null);

  // Edit S3 Document Modal State
  const [editingDoc, setEditingDoc] = useState(null);
  const [editDocForm, setEditDocForm] = useState({
    document_name: "",
    document_date: "",
  });
  const [editDocFile, setEditDocFile] = useState(null);
  const [updatingDoc, setUpdatingDoc] = useState(false);
  const [editDocError, setEditDocError] = useState("");

  const hasFetched = useRef(false);

  const openHistoryModal = (entityType, entityId, title) => {
    setHistoryModal({ isOpen: true, entityType, entityId, title });
  };

  const closeHistoryModal = () => {
    setHistoryModal((prev) => ({ ...prev, isOpen: false }));
  };

  const renderHistoryModal = () => (
    <RecordHistoryModal
      isOpen={historyModal.isOpen}
      onClose={closeHistoryModal}
      entityType={historyModal.entityType}
      entityId={historyModal.entityId}
      title={historyModal.title}
    />
  );

  const scrollToTop = () => {
    const mainEl = document.querySelector("main");
    if (mainEl) mainEl.scrollTo({ top: 0, behavior: "instant" });
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const toDateInputValue = (dateVal) => {
    if (!dateVal) return "";
    if (typeof dateVal === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())) {
      return dateVal.trim();
    }
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return "";
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const round2 = (num) => Math.round((Number(num) + Number.EPSILON) * 100) / 100;

  const getBillId = (bill) => bill?.bill_id || bill?.id;

  const getBillPending = (bill) => {
    if (!bill) return 0;
    if (bill.pending !== undefined && bill.pending !== null) {
      return round2(Number(bill.pending));
    }
    return round2(Math.max(0, Number(bill.amount || 0) - Number(bill.received || 0)));
  };

  const mergeBillSummary = (existingBill, apiBill) => {
    if (!apiBill) return existingBill;
    return {
      ...existingBill,
      amount: apiBill.amount ?? existingBill.amount,
      received: apiBill.received ?? existingBill.received,
      pending: apiBill.pending ?? existingBill.pending,
      status: apiBill.status ?? existingBill.status,
    };
  };

  const fetchCustomers = async (
    q = searchQuery,
    page = 1,
    limit = pageLimit,
    filters = {
      state: filterState,
      district: filterDistrict,
      town: filterTown,
    }
  ) => {
    setLoading(true);
    try {
      const params = { page, limit };
      if (q.trim()) params.q = q.trim();
      if (filters.state?.trim()) params.state = filters.state.trim();
      if (filters.district?.trim()) params.district = filters.district.trim();
      if (filters.town?.trim()) params.town = filters.town.trim();

      const res = await customerAPI.search(params);
      const list = res.data.customers || [];
      setCustomers(list);

      const apiPag = res.data.pagination || {};
      const total = Number(apiPag.total ?? list.length);
      const currentPage = Number(apiPag.page ?? apiPag.currentPage ?? page);
      const totalPages = Number(
        apiPag.totalPages ??
          apiPag.total_pages ??
          Math.max(1, Math.ceil(total / limit))
      );
      setPagination({ total, page: currentPage, totalPages });
    } catch (err) {
      console.error("Failed to fetch customers:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;
    fetchCustomers("", 1, 10, { state: "", district: "", town: "" });
    loadStates();
  }, []);

  // Auto-open customer's bills when redirected from Bills.jsx
  useEffect(() => {
    const targetId = location.state?.openCustomerId;
    if (!targetId) return;

    const openTargetCustomer = async () => {
      try {
        const res = await customerAPI.search({
          q: location.state?.openCustomerName || "",
          page: 1,
          limit: 100,
        });
        const matched = (res.data.customers || []).find(
          (c) => String(c.id) === String(targetId)
        );
        handleViewCustomer(
          matched || {
            id: targetId,
            customer_name: location.state?.openCustomerName || `Customer #${targetId}`,
            contact_person_name: "",
            phone_number: "",
            email: "",
          }
        );
      } catch {
        handleViewCustomer({
          id: targetId,
          customer_name: location.state?.openCustomerName || `Customer #${targetId}`,
          contact_person_name: "",
          phone_number: "",
          email: "",
        });
      } finally {
        navigate("/customers", { replace: true, state: null });
      }
    };

    openTargetCustomer();
  }, [location.state]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchCustomers(searchQuery, 1, pageLimit);
  };

  const handleLimitChange = (e) => {
    const newLimit = Number(e.target.value);
    setPageLimit(newLimit);
    fetchCustomers(searchQuery, 1, newLimit);
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > pagination.totalPages || loading) return;
    fetchCustomers(searchQuery, newPage, pageLimit);
  };

  const loadStates = async () => {
    if (statesList.length > 0 || loadingStates) return;
    setLoadingStates(true);
    setLocationError("");
    try {
      const res = await locationAPI.getStates();
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      setStatesList(list);
    } catch (err) {
      setLocationError(
        err.response?.data?.message || "Could not load states list."
      );
    } finally {
      setLoadingStates(false);
    }
  };

  const loadDistricts = async (stateName) => {
    const cleanState = (stateName || "").trim();
    if (!cleanState || districtsCache[cleanState]) return;
    setLoadingDistrictsState(cleanState);
    setLocationError("");
    try {
      const res = await locationAPI.getDistricts(cleanState);
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      setDistrictsCache((prev) => ({ ...prev, [cleanState]: list }));
    } catch (err) {
      setLocationError(
        err.response?.data?.message ||
          `Could not load districts for ${cleanState}.`
      );
    } finally {
      setLoadingDistrictsState((prev) => (prev === cleanState ? "" : prev));
    }
  };

  const handleCreateCustomer = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    const trimmedEmail = formData.email.trim();
    const trimmedPhone = formData.phone_number.trim();
    const trimmedGst = formData.gst_number.trim().toUpperCase();
    const addressPayload = buildAddressPayload(formData.address, {
      skipIfOnlyDefaultState: true,
    });

    if (trimmedPhone && !/^\d{10}$/.test(trimmedPhone)) {
      setError("Phone number must be exactly 10 digits.");
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        customer_name: formData.customer_name.trim(),
        contact_person_name: formData.contact_person_name.trim(),
      };
      if (trimmedEmail) payload.email = trimmedEmail;
      if (trimmedPhone) payload.phone_number = trimmedPhone;
      if (trimmedGst) payload.gst_number = trimmedGst;
      if (addressPayload) payload.address = addressPayload;

      const res = await customerAPI.create(payload);

      setSuccessMsg(res.data.message || "Customer created successfully!");
      setFormData({
        customer_name: "",
        contact_person_name: "",
        email: "",
        phone_number: "",
        gst_number: "",
        address: { ...EMPTY_ADDRESS, state: "Assam" },
      });
      setShowModal(false);
      fetchCustomers(searchQuery, 1, pageLimit);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to create customer. Please check all fields."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // EDIT CUSTOMER HANDLERS
  const openEditCustomerModal = (cust) => {
    setEditCustomerError("");
    setEditingCustomer(cust);
    const parsedAddr = parseCustomerAddress(cust.address);
    const initialState = parsedAddr.state || "Assam";
    setEditCustomerForm({
      customer_name: cust.customer_name || "",
      contact_person_name: cust.contact_person_name || "",
      email: cust.email || "",
      phone_number: cust.phone_number || "",
      gst_number: cust.gst_number || "",
      address: { ...parsedAddr, state: initialState },
    });
    loadStates();
    loadDistricts(initialState);
  };

  const handleUpdateCustomer = async (e) => {
    e.preventDefault();
    if (!editingCustomer) return;

    setEditCustomerError("");

    const payload = {};
    const trimmedName = editCustomerForm.customer_name.trim();
    const trimmedContact = editCustomerForm.contact_person_name.trim();
    const trimmedEmail = editCustomerForm.email.trim();
    const trimmedPhone = editCustomerForm.phone_number.trim();
    const trimmedGst = editCustomerForm.gst_number.trim().toUpperCase();
    const oldAddress = buildAddressPayload(
      parseCustomerAddress(editingCustomer.address)
    );
    const newAddress = buildAddressPayload(editCustomerForm.address, {
      skipIfOnlyDefaultState: !oldAddress,
    });

    if (trimmedName !== (editingCustomer.customer_name || "").trim()) {
      if (!trimmedName) {
        setEditCustomerError("Customer / Organization Name cannot be empty.");
        return;
      }
      payload.customer_name = trimmedName;
    }

    if (trimmedContact !== (editingCustomer.contact_person_name || "").trim()) {
      if (!trimmedContact) {
        setEditCustomerError("Contact Person Name cannot be empty.");
        return;
      }
      payload.contact_person_name = trimmedContact;
    }

    if (trimmedEmail !== (editingCustomer.email || "").trim()) {
      payload.email = trimmedEmail || null;
    }

    if (trimmedPhone !== (editingCustomer.phone_number || "").trim()) {
      if (trimmedPhone && !/^\d{10}$/.test(trimmedPhone)) {
        setEditCustomerError("Phone number must be exactly 10 digits.");
        return;
      }
      payload.phone_number = trimmedPhone || null;
    }

    if (trimmedGst !== (editingCustomer.gst_number || "").trim().toUpperCase()) {
      payload.gst_number = trimmedGst || null;
    }

    if (JSON.stringify(newAddress) !== JSON.stringify(oldAddress)) {
      payload.address = newAddress;
    }

    if (Object.keys(payload).length === 0) {
      setEditCustomerError("No changes detected. Modify at least one field to save.");
      return;
    }

    setUpdatingCustomer(true);
    try {
      const res = await customerAPI.update(editingCustomer.id, payload);
      const updatedCustomer = {
        ...editingCustomer,
        ...payload,
        ...(res.data?.customer || {}),
      };

      setCustomers((prev) =>
        prev.map((c) => (c.id === editingCustomer.id ? updatedCustomer : c))
      );

      if (viewingCustomer && viewingCustomer.id === editingCustomer.id) {
        setViewingCustomer(updatedCustomer);
        setDetailSuccessMsg(res.data?.message || "Customer updated successfully!");
      } else {
        setSuccessMsg(res.data?.message || "Customer updated successfully!");
      }

      setEditingCustomer(null);
    } catch (err) {
      setEditCustomerError(
        err.response?.data?.message ||
          "Unable to update customer. Check for duplicate email/phone or invalid fields."
      );
    } finally {
      setUpdatingCustomer(false);
    }
  };

  // EXPORT CUSTOMER LEDGER (EXCEL) HANDLERS
  const openLedgerModal = (cust) => {
    setLedgerError("");
    setLedgerFilters({
      status: "all",
      date_from: "",
      date_to: "",
    });
    setLedgerCustomer(cust);
  };

  const closeLedgerModal = () => {
    if (exportingLedger) return;
    setLedgerCustomer(null);
    setLedgerError("");
  };

  const extractLedgerFilename = (disposition, customerName) => {
    if (disposition) {
      const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      if (utf8Match?.[1]) {
        return decodeURIComponent(utf8Match[1].trim());
      }
      const basicMatch = disposition.match(/filename="?([^";]+)"?/i);
      if (basicMatch?.[1]) {
        return basicMatch[1].trim();
      }
    }
    const safeName = (customerName || "Customer")
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "");
    return `Customer_Ledger_${safeName || "Customer"}.xlsx`;
  };

  const handleExportLedger = async (e) => {
    e.preventDefault();
    if (!ledgerCustomer) return;

    setLedgerError("");

        if (ledgerFilters.date_from && ledgerFilters.date_from > todayDate) {
      setLedgerError("From Date cannot be in the future.");
      return;
    }

    if (ledgerFilters.date_to && ledgerFilters.date_to > todayDate) {
      setLedgerError("To Date cannot be in the future.");
      return;
    }

    if (
      ledgerFilters.date_from &&
      ledgerFilters.date_to &&
      ledgerFilters.date_from > ledgerFilters.date_to
    ) {
      setLedgerError("From Date cannot be later than To Date.");
      return;
    }


    const params = {};
    if (ledgerFilters.status) params.status = ledgerFilters.status;
    if (ledgerFilters.date_from) params.date_from = ledgerFilters.date_from;
    if (ledgerFilters.date_to) params.date_to = ledgerFilters.date_to;

    setExportingLedger(true);
    try {
      const res = await customerAPI.exportLedger(ledgerCustomer.id, params);
      const contentType = res.headers?.["content-type"] || "";

      // Guard against JSON errors returned with a 200 status
      if (contentType.includes("application/json")) {
        const text = await res.data.text();
        const parsed = JSON.parse(text);
        setLedgerError(
          parsed?.message || "Unable to generate customer ledger Excel file."
        );
        return;
      }

      const filename = extractLedgerFilename(
        res.headers?.["content-disposition"],
        ledgerCustomer.customer_name
      );

      const blob = new Blob([res.data], {
        type:
          contentType ||
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);

      setLedgerCustomer(null);
      setDetailSuccessMsg(`Downloaded ${filename}`);
    } catch (err) {
      let msg = "Unable to generate customer ledger Excel file.";
      const data = err?.response?.data;
      if (data instanceof Blob) {
        try {
          const text = await data.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) msg = parsed.message;
        } catch {
          // Keep default error message
        }
      } else if (data?.message) {
        msg = data.message;
      }
      setLedgerError(msg);
    } finally {
      setExportingLedger(false);
    }
  };

  // VIEW CUSTOMER, BILLS, PAYMENTS, VISITS & S3 DOCUMENTS
  const loadPaymentsForBill = async (billId) => {
    setPayments([]);
    setPaymentError("");
    setLoadingPayments(true);

    try {
      const res = await paymentAPI.listByBill(billId);
      setPayments(res.data.payments || res.data.data || []);

      if (res.data?.bill) {
        setSelectedBill((prev) =>
          prev && getBillId(prev) === billId
            ? mergeBillSummary(prev, res.data.bill)
            : prev
        );
        setCustomerBills((prev) =>
          prev.map((b) =>
            getBillId(b) === billId ? mergeBillSummary(b, res.data.bill) : b
          )
        );
      }
    } catch (err) {
      setPaymentError(
        err.response?.data?.message || "Failed to load payment history."
      );
    } finally {
      setLoadingPayments(false);
    }
  };

  const loadVisitsForBill = async (billId) => {
    setVisits([]);
    setVisitError("");
    setLoadingVisits(true);

    try {
      const res = await visitAPI.listByBill(billId);
      setVisits(res.data.visits || res.data.data || []);
    } catch (err) {
      setVisitError(
        err.response?.data?.message || "Failed to load visit records."
      );
    } finally {
      setLoadingVisits(false);
    }
  };

  const openBillDetails = async (
    bill,
    forceRefreshDocs = false,
    initialTab = "payments"
  ) => {
    const billId = getBillId(bill);
    setSelectedBill(bill);
    setActiveBillTab(initialTab);
    setSelectedFile(null);
    setDocName("");
    setDocDate(todayDate);
    setDocError("");
    setDocSuccess("");
    setPaymentError("");
    setPaymentSuccess("");
    setVisitError("");
    setVisitSuccess("");
    setDetailSuccessMsg("");
    scrollToTop();

    const paymentsPromise = loadPaymentsForBill(billId);
    const visitsPromise = loadVisitsForBill(billId);

    const docsPromise = (async () => {
      if (!forceRefreshDocs && Array.isArray(bill.documents)) {
        setDocuments(bill.documents);
        setLoadingDocs(false);
        return;
      }

      setDocuments([]);
      setLoadingDocs(true);

      try {
        const res = await documentAPI.listByBill(billId);
        setDocuments(res.data.documents || res.data.data || []);
      } catch (err) {
        setDocError(
          err.response?.data?.message || "Failed to load attached documents."
        );
      } finally {
        setLoadingDocs(false);
      }
    })();

    await Promise.all([paymentsPromise, visitsPromise, docsPromise]);
  };

  const loadCustomerBills = async (
    customerId,
    sort = customerBillsSortBy,
    page = 1,
    limit = customerBillsLimit
  ) => {
    setLoadingCustomerBills(true);
    setDocError("");
    try {
      const params = { page, limit };
      if (sort) params.sort_by = sort;
      const res = await billAPI.getByCustomer(customerId, params);
      const matched = res.data.bills || res.data.data || [];
      setCustomerBills(matched);

      const apiPag = res.data.pagination || {};
      const total = Number(apiPag.total ?? matched.length);
      const currentPage = Number(apiPag.page ?? apiPag.currentPage ?? page);
      const totalPages = Number(
        apiPag.totalPages ??
          apiPag.total_pages ??
          Math.max(1, Math.ceil(total / limit))
      );
      setCustomerBillsPagination({ total, page: currentPage, totalPages });

      if (res.data?.total_pending_amount !== undefined) {
        setViewingCustomer((prev) =>
          prev && String(prev.id) === String(customerId)
            ? { ...prev, total_pending_amount: res.data.total_pending_amount }
            : prev
        );
      }
      return matched;
    } catch (err) {
      setDocError(
        err.response?.data?.message || "Could not load bills for this customer."
      );
      return [];
    } finally {
      setLoadingCustomerBills(false);
    }
  };

  const loadCustomerUnverifiedPayments = async (customerId) => {
    setLoadingCustomerUnverified(true);
    try {
      const res = await unverifiedPaymentAPI.listByCustomer(customerId);
      setCustomerUnverifiedPayments(res.data?.payments || []);
    } catch {
      setCustomerUnverifiedPayments([]);
    } finally {
      setLoadingCustomerUnverified(false);
    }
  };

  const handleViewCustomer = async (customer) => {
    setViewingCustomer(customer);
    setCustomerBills([]);
    setCustomerBillsPagination({ total: 0, page: 1, totalPages: 1 });
    setCustomerBillsSortBy("bill_date");
    setSelectedBill(null);
    setActiveBillTab("payments");
    setDocuments([]);
    setPayments([]);
    setVisits([]);
    setDocError("");
    setDocSuccess("");
    setPaymentError("");
    setPaymentSuccess("");
    setVisitError("");
    setVisitSuccess("");
    setDetailSuccessMsg("");
    setCustomerUnverifiedPayments([]);
    scrollToTop();

    await Promise.all([
      loadCustomerBills(customer.id, "bill_date", 1, customerBillsLimit),
      loadCustomerUnverifiedPayments(customer.id),
    ]);
  };

  const handleCustomerBillsSortChange = (newSort) => {
    setCustomerBillsSortBy(newSort);
    if (viewingCustomer) {
      loadCustomerBills(viewingCustomer.id, newSort, 1, customerBillsLimit);
    }
  };

  const handleCustomerBillsLimitChange = (e) => {
    const newLimit = Number(e.target.value);
    setCustomerBillsLimit(newLimit);
    if (viewingCustomer) {
      loadCustomerBills(viewingCustomer.id, customerBillsSortBy, 1, newLimit);
    }
  };

  const handleCustomerBillsPageChange = (newPage) => {
    if (
      !viewingCustomer ||
      newPage < 1 ||
      newPage > customerBillsPagination.totalPages ||
      loadingCustomerBills
    ) {
      return;
    }
    loadCustomerBills(
      viewingCustomer.id,
      customerBillsSortBy,
      newPage,
      customerBillsLimit
    );
  };

  const handleBackToBills = () => {
    setSelectedBill(null);
    setActiveBillTab("payments");
    setDocuments([]);
    setPayments([]);
    setVisits([]);
    setSelectedFile(null);
    setDocName("");
    setDocError("");
    setDocSuccess("");
    setPaymentError("");
    setPaymentSuccess("");
    setVisitError("");
    setVisitSuccess("");
    setDetailSuccessMsg("");
    setEditingDoc(null);
    setShowPaymentModal(false);
    setEditingPayment(null);
    setShowVisitModal(false);
    setEditingVisit(null);
    setActiveVisitForDocs(null);
    setEditingVisitDoc(null);
    scrollToTop();
  };

  const handleBackToCustomers = () => {
    setViewingCustomer(null);
    setCustomerBills([]);
    setCustomerUnverifiedPayments([]);
    setCustomerBillsPagination({ total: 0, page: 1, totalPages: 1 });
    setCustomerBillsSortBy("bill_date");
    setSelectedBill(null);
    setActiveBillTab("payments");
    setDocuments([]);
    setPayments([]);
    setVisits([]);
    setDocError("");
    setDocSuccess("");
    setPaymentError("");
    setPaymentSuccess("");
    setVisitError("");
    setVisitSuccess("");
    setDetailSuccessMsg("");
    setShowCreateBillModal(false);
    setEditingBill(null);
    setEditingDoc(null);
    setShowPaymentModal(false);
    setEditingPayment(null);
    setShowVisitModal(false);
    setEditingVisit(null);
    setActiveVisitForDocs(null);
    setEditingVisitDoc(null);
    scrollToTop();
  };

  // CREATE BILL HANDLERS
  const openCreateBillModal = () => {
    setBillModalError("");
    setNewBillForm({
      bill_number: "",
      bill_date: todayDate,
      amount: "",
      remarks: "",
    });
    setNewBillFile(null);
    setNewBillDocName("");
    setNewBillDocDate(todayDate);
    setShowCreateBillModal(true);
  };

  const handleCreateBillForCustomer = async (e) => {
    e.preventDefault();
    if (!viewingCustomer) return;

    const parsedAmount = parseFloat(newBillForm.amount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setBillModalError("Please enter a valid total bill amount greater than 0.");
      return;
    }

    setBillModalError("");
    setCreatingBill(true);

    try {
      const payload = {
        customer_id: Number(viewingCustomer.id),
        bill_number: newBillForm.bill_number.trim(),
        bill_date: newBillForm.bill_date,
        amount: parsedAmount,
        remarks: newBillForm.remarks.trim(),
      };

      const createRes = await billAPI.create(payload);

      // Refresh customer's bills so the newly created bill appears immediately
      const updatedBills = await loadCustomerBills(
        viewingCustomer.id,
        customerBillsSortBy,
        1,
        customerBillsLimit
      );

      const createdId =
        createRes.data?.bill?.bill_id ||
        createRes.data?.bill?.id ||
        createRes.data?.bill_id ||
        createRes.data?.id ||
        createRes.data?.data?.bill_id ||
        createRes.data?.data?.id;

      const matchedBill =
        updatedBills.find(
          (b) => createdId && String(getBillId(b)) === String(createdId)
        ) ||
        updatedBills.find((b) => b.bill_number === payload.bill_number) ||
        updatedBills[0];

      let uploadWarning = "";
      let uploadedFirstDoc = false;

      // If a file was attached during bill creation, upload it to AWS S3 immediately
      if (newBillFile && matchedBill) {
        try {
          const billId = getBillId(matchedBill);
          const formDataUpload = new FormData();
          formDataUpload.append("file", newBillFile);
          formDataUpload.append(
            "document_name",
            newBillDocName.trim() || newBillFile.name.replace(/\.[^/.]+$/, "")
          );
          formDataUpload.append("document_date", newBillDocDate || payload.bill_date);

          await documentAPI.upload(billId, formDataUpload);
          uploadedFirstDoc = true;
        } catch (uploadErr) {
          uploadWarning =
            uploadErr.response?.data?.message ||
            "Bill was created, but the document upload failed. You can retry under Documents.";
        }
      }

      setShowCreateBillModal(false);

      if (matchedBill) {
        const targetTab = uploadedFirstDoc || uploadWarning ? "documents" : "payments";
        await openBillDetails(matchedBill, true, targetTab);
        if (uploadWarning) {
          setDocError(uploadWarning);
        } else if (uploadedFirstDoc) {
          setDocSuccess("Bill created and document uploaded to AWS S3!");
        } else {
          setDetailSuccessMsg(
            "Bill created! You can now record payments, log visits, or upload S3 documents."
          );
        }
      }
    } catch (err) {
      setBillModalError(
        err.response?.data?.message ||
          "Unable to create bill. Please check all required fields."
      );
    } finally {
      setCreatingBill(false);
    }
  };

  // ==================== EDIT BILL HANDLERS ====================
  const openEditBillModal = (bill) => {
    setEditBillError("");
    setEditingBill(bill);
    setEditBillForm({
      bill_number: bill.bill_number || "",
      bill_date: toDateInputValue(bill.bill_date),
      amount:
        bill.amount !== undefined && bill.amount !== null
          ? String(Number(bill.amount))
          : "",
      remarks: bill.remarks ?? bill.remark ?? "",
    });
  };

  const handleUpdateBill = async (e) => {
    e.preventDefault();
    if (!editingBill) return;

    setEditBillError("");

    const parsedAmount = parseFloat(editBillForm.amount);
    const currentReceived = Number(editingBill.received || 0);

    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setEditBillError("Please enter a valid total amount greater than 0.");
      return;
    }

    if (round2(parsedAmount) < round2(currentReceived)) {
      setEditBillError(
        `Total bill amount cannot be less than the already received amount (${formatCurrency(
          currentReceived
        )}).`
      );
      return;
    }

    const payload = {};
    const trimmedNumber = editBillForm.bill_number.trim();
    const trimmedRemarks = editBillForm.remarks.trim();
    const originalDate = toDateInputValue(editingBill.bill_date);
    const originalRemarks = (editingBill.remarks ?? editingBill.remark ?? "").trim();

    if (trimmedNumber !== (editingBill.bill_number || "").trim()) {
      if (!trimmedNumber) {
        setEditBillError("Bill Number cannot be empty.");
        return;
      }
      payload.bill_number = trimmedNumber;
    }

    if (editBillForm.bill_date !== originalDate) {
      if (!editBillForm.bill_date) {
        setEditBillError("Bill Date is required.");
        return;
      }
      payload.bill_date = editBillForm.bill_date;
    }

    if (round2(parsedAmount) !== round2(Number(editingBill.amount || 0))) {
      payload.amount = parsedAmount;
    }

    if (trimmedRemarks !== originalRemarks) {
      payload.remarks = trimmedRemarks;
    }

    if (Object.keys(payload).length === 0) {
      setEditBillError("No changes detected. Modify at least one field to save.");
      return;
    }

    const billId = getBillId(editingBill);
    setUpdatingBill(true);

    try {
      const res = await billAPI.update(billId, payload);
      const returnedBill = res.data?.bill || {};
      const computedPending = round2(Math.max(0, parsedAmount - currentReceived));
      const computedStatus =
        parsedAmount > 0 && currentReceived >= parsedAmount
          ? "paid"
          : currentReceived > 0
          ? "partially_paid"
          : "pending";

      const mergedBill = {
        ...editingBill,
        ...payload,
        pending: computedPending,
        status: computedStatus,
        ...returnedBill,
        documents: editingBill.documents,
      };

      setCustomerBills((prev) =>
        prev.map((b) => (getBillId(b) === billId ? mergedBill : b))
      );

      if (selectedBill && getBillId(selectedBill) === billId) {
        setSelectedBill(mergedBill);
      }

      setDetailSuccessMsg(res.data?.message || "Bill updated successfully!");
      setEditingBill(null);
    } catch (err) {
      setEditBillError(
        err.response?.data?.message ||
          "Unable to update bill. Check for duplicate bill number or invalid values."
      );
    } finally {
      setUpdatingBill(false);
    }
  };

  // PAYMENT ADD / EDIT HANDLERS
  const openAddPaymentModal = () => {
    setPaymentModalError("");
    setEditingPayment(null);
    setPaymentForm({
      payment_date: todayDate,
      amount: "",
      payment_mode: "NEFT",
      bank_name: "",
      payment_reference_id: "",
      remarks: "",
    });
    setShowPaymentModal(true);
  };

  const openEditPaymentModal = (payment) => {
    setPaymentModalError("");
    setEditingPayment(payment);
    setPaymentForm({
      payment_date: toDateInputValue(payment.payment_date),
      amount:
        payment.amount !== undefined && payment.amount !== null
          ? String(Number(payment.amount))
          : "",
      payment_mode: payment.payment_mode || "",
      bank_name: payment.bank_name || "",
      payment_reference_id: payment.payment_reference_id || "",
      remarks: payment.remarks || "",
    });
    setShowPaymentModal(true);
  };

  const closePaymentModal = () => {
    if (savingPayment) return;
    setShowPaymentModal(false);
    setEditingPayment(null);
    setPaymentModalError("");
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (!selectedBill) return;

    setPaymentModalError("");
    setPaymentError("");
    setPaymentSuccess("");

    const billId = getBillId(selectedBill);
    const parsedAmount = parseFloat(paymentForm.amount);

    if (!paymentForm.payment_date) {
      setPaymentModalError("Payment date is required.");
      return;
    }

    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setPaymentModalError("Payment amount must be greater than zero.");
      return;
    }

    const currentPending = getBillPending(selectedBill);
    const maxAllowed = editingPayment
      ? round2(currentPending + Number(editingPayment.amount || 0))
      : currentPending;

    if (round2(parsedAmount) > maxAllowed) {
      setPaymentModalError(
        `Payment amount cannot exceed the remaining balance (${formatCurrency(
          maxAllowed
        )}).`
      );
      return;
    }

    setSavingPayment(true);

    try {
      let res;
      if (editingPayment) {
        const updatePayload = {
          payment_date: paymentForm.payment_date,
          amount: parsedAmount,
          payment_mode: paymentForm.payment_mode.trim() || null,
          bank_name: paymentForm.bank_name.trim() || null,
          payment_reference_id: paymentForm.payment_reference_id.trim() || null,
          remarks: paymentForm.remarks.trim() || null,
        };
        res = await paymentAPI.update(editingPayment.id, updatePayload);
      } else {
        const addPayload = {
          payment_date: paymentForm.payment_date,
          amount: parsedAmount,
        };
        if (paymentForm.payment_mode.trim()) {
          addPayload.payment_mode = paymentForm.payment_mode.trim();
        }
        if (paymentForm.bank_name.trim()) {
          addPayload.bank_name = paymentForm.bank_name.trim();
        }
        if (paymentForm.payment_reference_id.trim()) {
          addPayload.payment_reference_id = paymentForm.payment_reference_id.trim();
        }
        if (paymentForm.remarks.trim()) {
          addPayload.remarks = paymentForm.remarks.trim();
        }
        res = await paymentAPI.add(billId, addPayload);
      }

      if (res.data?.bill) {
        setSelectedBill((prev) => mergeBillSummary(prev, res.data.bill));
        setCustomerBills((prev) =>
          prev.map((b) =>
            getBillId(b) === billId ? mergeBillSummary(b, res.data.bill) : b
          )
        );
      }

      const wasEdit = Boolean(editingPayment);
      setShowPaymentModal(false);
      setEditingPayment(null);
      setActiveBillTab("payments");
      await loadPaymentsForBill(billId);
      setPaymentSuccess(
        res.data?.message ||
          (wasEdit ? "Payment updated successfully!" : "Payment added successfully!")
      );
    } catch (err) {
      setPaymentModalError(
        err.response?.data?.message ||
          "Unable to save payment. Please verify the details and try again."
      );
    } finally {
      setSavingPayment(false);
    }
  };

  // BILL VISIT ADD / EDIT HANDLERS
  const openAddVisitModal = () => {
    setVisitModalError("");
    setEditingVisit(null);
    setVisitForm({
      visitor_person_name: "",
      visit_date: todayDate,
      meet_with: "",
      designation: "",
      contact_number: "",
      remarks: "",
      remarks_2: "",
    });
    setShowVisitModal(true);
  };

  const openEditVisitModal = (visit) => {
    setVisitModalError("");
    setEditingVisit(visit);
    setVisitForm({
      visitor_person_name: visit.visitor_person_name || "",
      visit_date: toDateInputValue(visit.visit_date),
      meet_with: visit.meet_with || "",
      designation: visit.designation || "",
      contact_number: visit.contact_number || "",
      remarks: visit.remarks || "",
      remarks_2: visit.remarks_2 || "",
    });
    setShowVisitModal(true);
  };

  const closeVisitModal = () => {
    if (savingVisit) return;
    setShowVisitModal(false);
    setEditingVisit(null);
    setVisitModalError("");
  };

  const handleSaveVisit = async (e) => {
    e.preventDefault();
    if (!selectedBill) return;

    setVisitModalError("");
    setVisitError("");
    setVisitSuccess("");

    const billId = getBillId(selectedBill);
    const trimmedName = visitForm.visitor_person_name.trim();
    const trimmedMeetWith = visitForm.meet_with.trim();
    const trimmedDesignation = visitForm.designation.trim();
    const trimmedContact = visitForm.contact_number.trim();
    const trimmedRemarks = visitForm.remarks.trim();
    const trimmedRemarks2 = visitForm.remarks_2.trim();

    if (!trimmedName) {
      setVisitModalError("Visitor Name is required.");
      return;
    }

    if (!visitForm.visit_date) {
      setVisitModalError("Visit Date is required.");
      return;
    }

    setSavingVisit(true);

    try {
      let res;
      if (editingVisit) {
        const payload = {};
        const originalName = (editingVisit.visitor_person_name || "").trim();
        const originalDate = toDateInputValue(editingVisit.visit_date);
        const originalMeetWith = (editingVisit.meet_with || "").trim();
        const originalDesignation = (editingVisit.designation || "").trim();
        const originalContact = (editingVisit.contact_number || "").trim();
        const originalRemarks = (editingVisit.remarks || "").trim();
        const originalRemarks2 = (editingVisit.remarks_2 || "").trim();

        if (trimmedName !== originalName) {
          payload.visitor_person_name = trimmedName;
        }
        if (visitForm.visit_date !== originalDate) {
          payload.visit_date = visitForm.visit_date;
        }
        if (trimmedMeetWith !== originalMeetWith) {
          payload.meet_with = trimmedMeetWith || null;
        }
        if (trimmedDesignation !== originalDesignation) {
          payload.designation = trimmedDesignation || null;
        }
        if (trimmedContact !== originalContact) {
          payload.contact_number = trimmedContact || null;
        }
        if (trimmedRemarks !== originalRemarks) {
          payload.remarks = trimmedRemarks || null;
        }
        if (trimmedRemarks2 !== originalRemarks2) {
          payload.remarks_2 = trimmedRemarks2 || null;
        }

        if (Object.keys(payload).length === 0) {
          setVisitModalError(
            "No changes detected. Modify at least one field to save."
          );
          setSavingVisit(false);
          return;
        }

        res = await visitAPI.update(editingVisit.id, payload);
      } else {
        const payload = {
          visitor_person_name: trimmedName,
          visit_date: visitForm.visit_date,
        };
        if (trimmedMeetWith) payload.meet_with = trimmedMeetWith;
        if (trimmedDesignation) payload.designation = trimmedDesignation;
        if (trimmedContact) payload.contact_number = trimmedContact;
        if (trimmedRemarks) payload.remarks = trimmedRemarks;
        if (trimmedRemarks2) payload.remarks_2 = trimmedRemarks2;
        res = await visitAPI.create(billId, payload);
      }

      const wasEdit = Boolean(editingVisit);
      setShowVisitModal(false);
      setEditingVisit(null);
      setActiveBillTab("visits");
      await loadVisitsForBill(billId);
      setVisitSuccess(
        res.data?.message ||
          (wasEdit
            ? "Visit record updated successfully!"
            : "Visit record created successfully!")
      );
    } catch (err) {
      setVisitModalError(
        err.response?.data?.message ||
          "Unable to save visit record. Please verify all fields."
      );
    } finally {
      setSavingVisit(false);
    }
  };

  // VISIT DOCUMENTS (S3) HANDLERS
  const validateVisitDocFile = (file) => {
    if (!file) return "Please select a file.";
    if (file.size > VISIT_DOC_MAX_BYTES) {
      return "File size exceeds the 10 MB limit.";
    }
    if (file.type && !VISIT_DOC_MIME_TYPES.has(file.type)) {
      return "Unsupported file type. Allowed: PDF, JPG, PNG, WebP, DOC, DOCX, XLS, XLSX.";
    }
    return "";
  };

  const loadVisitDocs = async (visitId) => {
    setLoadingVisitDocs(true);
    setVisitDocError("");
    try {
      const res = await visitDocumentAPI.listByVisit(visitId);
      const list = Array.isArray(res.data)
        ? res.data
        : res.data?.data || res.data?.documents || [];
      setVisitDocs(Array.isArray(list) ? list : []);
    } catch (err) {
      setVisitDocError(
        err.response?.data?.message || "Failed to load visit documents."
      );
      setVisitDocs([]);
    } finally {
      setLoadingVisitDocs(false);
    }
  };

  const openVisitDocsModal = (visit) => {
    setActiveVisitForDocs(visit);
    setVisitDocs([]);
    setVisitDocFile(null);
    setVisitDocName("");
    setVisitDocDate(todayDate);
    setVisitDocError("");
    setVisitDocSuccess("");
    setEditingVisitDoc(null);
    setEditVisitDocFile(null);
    setEditVisitDocError("");
    loadVisitDocs(visit.id);
  };

  const closeVisitDocsModal = () => {
    if (uploadingVisitDoc || updatingVisitDoc) return;
    setActiveVisitForDocs(null);
    setVisitDocs([]);
    setVisitDocFile(null);
    setVisitDocName("");
    setVisitDocError("");
    setVisitDocSuccess("");
    setEditingVisitDoc(null);
    setEditVisitDocFile(null);
    setEditVisitDocError("");
  };

  const handleUploadVisitDoc = async (e) => {
    e.preventDefault();
    if (!activeVisitForDocs) return;

    setVisitDocError("");
    setVisitDocSuccess("");

    const fileErr = validateVisitDocFile(visitDocFile);
    if (fileErr) {
      setVisitDocError(fileErr);
      return;
    }
    if (!visitDocName.trim() || !visitDocDate) {
      setVisitDocError("Document name and date are required.");
      return;
    }
    if (visitDocDate > todayDate) {
      setVisitDocError("Document date cannot be in the future.");
      return;
    }

    setUploadingVisitDoc(true);
    try {
      const formDataUpload = new FormData();
      formDataUpload.append("file", visitDocFile);
      formDataUpload.append("document_name", visitDocName.trim());
      formDataUpload.append("document_date", visitDocDate);

      const res = await visitDocumentAPI.upload(
        activeVisitForDocs.id,
        formDataUpload
      );
      setVisitDocSuccess(
        res.data?.message || "Visit document uploaded successfully!"
      );
      setVisitDocFile(null);
      setVisitDocName("");
      setVisitDocDate(todayDate);
      const input = document.getElementById("visit-s3-doc-input");
      if (input) input.value = "";

      await loadVisitDocs(activeVisitForDocs.id);
    } catch (err) {
      setVisitDocError(
        err.response?.data?.message ||
          "Upload failed. Check file type, 10 MB limit, and metadata."
      );
    } finally {
      setUploadingVisitDoc(false);
    }
  };

  const handleViewVisitDoc = async (doc) => {
    const docId = doc.id ?? doc.document_id;
    if (!docId) return;
    setVisitDocError("");
    setOpeningVisitDocId(docId);
    try {
      const res = await visitDocumentAPI.getSignedUrl(docId);
      const signedUrl =
        res.data?.url || res.data?.signedUrl || res.data?.data?.url;
      if (signedUrl) {
        window.open(signedUrl, "_blank", "noopener,noreferrer");
      } else {
        setVisitDocError("Signed URL was not returned by the server.");
      }
    } catch (err) {
      setVisitDocError(
        err.response?.data?.message ||
          "Could not generate temporary link for this visit document."
      );
    } finally {
      setOpeningVisitDocId(null);
    }
  };

  const openEditVisitDocModal = (doc) => {
    setEditVisitDocError("");
    setEditingVisitDoc(doc);
    setEditVisitDocForm({
      document_name: doc.document_name || doc.original_file_name || "",
      document_date: toDateInputValue(doc.document_date || doc.created_at),
    });
    setEditVisitDocFile(null);
  };

  const handleUpdateVisitDoc = async (e) => {
    e.preventDefault();
    if (!editingVisitDoc || !activeVisitForDocs) return;

    setEditVisitDocError("");

    const trimmedName = editVisitDocForm.document_name.trim();
    const originalName = (
      editingVisitDoc.document_name ||
      editingVisitDoc.original_file_name ||
      ""
    ).trim();
    const originalDate = toDateInputValue(
      editingVisitDoc.document_date || editingVisitDoc.created_at
    );

    if (!trimmedName) {
      setEditVisitDocError("Document Name cannot be empty.");
      return;
    }
    if (
      editVisitDocForm.document_date &&
      editVisitDocForm.document_date > todayDate
    ) {
      setEditVisitDocError("Document Date cannot be in the future.");
      return;
    }
    if (editVisitDocFile) {
      const fileErr = validateVisitDocFile(editVisitDocFile);
      if (fileErr) {
        setEditVisitDocError(fileErr);
        return;
      }
    }

    const uploadData = new FormData();
    let hasChanges = false;

    if (trimmedName !== originalName) {
      uploadData.append("document_name", trimmedName);
      hasChanges = true;
    }
    if (
      editVisitDocForm.document_date &&
      editVisitDocForm.document_date !== originalDate
    ) {
      uploadData.append("document_date", editVisitDocForm.document_date);
      hasChanges = true;
    }
    if (editVisitDocFile) {
      uploadData.append("file", editVisitDocFile);
      hasChanges = true;
    }

    if (!hasChanges) {
      setEditVisitDocError(
        "No changes detected. Update the name, date, or choose a replacement file."
      );
      return;
    }

    const docId = editingVisitDoc.id ?? editingVisitDoc.document_id;
    setUpdatingVisitDoc(true);
    try {
      const res = await visitDocumentAPI.update(docId, uploadData);
      setVisitDocSuccess(
        res.data?.message || "Visit document updated successfully!"
      );
      setEditingVisitDoc(null);
      setEditVisitDocFile(null);
      await loadVisitDocs(activeVisitForDocs.id);
    } catch (err) {
      setEditVisitDocError(
        err.response?.data?.message ||
          "Unable to update visit document. Please verify the fields."
      );
    } finally {
      setUpdatingVisitDoc(false);
    }
  };

  const handleDeleteVisitDoc = async (doc) => {
    if (!isAdmin || !activeVisitForDocs) return;
    const docId = doc.id ?? doc.document_id;
    const label =
      doc.document_name || doc.original_file_name || `Document #${docId}`;
    if (!window.confirm(`Soft-delete visit document "${label}"?`)) return;

    const key = `visit-document-${docId}`;
    setDeletingKey(key);
    setVisitDocError("");
    setVisitDocSuccess("");
    try {
      const res = await adminRecordAPI.softDelete("visit-document", docId);
      setVisitDocSuccess(
        res.data?.message || `"${label}" moved to Recycle Bin.`
      );
      await loadVisitDocs(activeVisitForDocs.id);
    } catch (err) {
      setVisitDocError(
        err.response?.data?.message || "Unable to delete visit document."
      );
    } finally {
      setDeletingKey(null);
    }
  };

  // S3 DOCUMENTS UPLOAD / EDIT / VIEW
  const handleUploadDocument = async (e) => {
    e.preventDefault();
    if (!selectedFile || !selectedBill || !docName.trim() || !docDate) return;

    const billId = getBillId(selectedBill);
    setDocError("");
    setDocSuccess("");
    setUploadingDoc(true);

    try {
      const formDataUpload = new FormData();
      formDataUpload.append("file", selectedFile);
      formDataUpload.append("document_name", docName.trim());
      formDataUpload.append("document_date", docDate);

      const res = await documentAPI.upload(billId, formDataUpload);
      setDocSuccess(res.data.message || "Document uploaded to AWS S3!");
      setSelectedFile(null);
      setDocName("");

      const fileInput = document.getElementById("cust-s3-doc-input");
      if (fileInput) fileInput.value = "";

      const listRes = await documentAPI.listByBill(billId);
      const updatedDocs = listRes.data.documents || listRes.data.data || [];
      setDocuments(updatedDocs);
      setCustomerBills((prev) =>
        prev.map((b) =>
          getBillId(b) === billId ? { ...b, documents: updatedDocs } : b
        )
      );
    } catch (err) {
      setDocError(
        err.response?.data?.message ||
          "Upload failed. Ensure document name, date, and file are valid."
      );
    } finally {
      setUploadingDoc(false);
    }
  };

  const openEditDocModal = (doc) => {
    setEditDocError("");
    setEditingDoc(doc);
    setEditDocForm({
      document_name: doc.document_name || doc.file_name || doc.original_name || "",
      document_date: toDateInputValue(doc.document_date || doc.created_at),
    });
    setEditDocFile(null);
  };

  const handleUpdateDocument = async (e) => {
    e.preventDefault();
    if (!editingDoc || !selectedBill) return;

    setEditDocError("");

    const trimmedName = editDocForm.document_name.trim();
    const originalName = (
      editingDoc.document_name ||
      editingDoc.file_name ||
      editingDoc.original_name ||
      ""
    ).trim();
    const originalDate = toDateInputValue(
      editingDoc.document_date || editingDoc.created_at
    );

    if (!trimmedName) {
      setEditDocError("Document Name cannot be empty.");
      return;
    }

    const uploadData = new FormData();
    let hasChanges = false;

    if (trimmedName !== originalName) {
      uploadData.append("document_name", trimmedName);
      hasChanges = true;
    }

    if (editDocForm.document_date && editDocForm.document_date !== originalDate) {
      uploadData.append("document_date", editDocForm.document_date);
      hasChanges = true;
    }

    if (editDocFile) {
      uploadData.append("file", editDocFile);
      hasChanges = true;
    }

    if (!hasChanges) {
      setEditDocError(
        "No changes detected. Update the name, date, or select a replacement file."
      );
      return;
    }

    const docId = editingDoc.document_id || editingDoc.id;
    const billId = getBillId(selectedBill);
    setUpdatingDoc(true);

    try {
      const res = await documentAPI.update(docId, uploadData);
      const listRes = await documentAPI.listByBill(billId);
      const updatedDocs = listRes.data.documents || listRes.data.data || [];
      setDocuments(updatedDocs);
      setCustomerBills((prev) =>
        prev.map((b) =>
          getBillId(b) === billId ? { ...b, documents: updatedDocs } : b
        )
      );
      setDocSuccess(res.data?.message || "Document updated successfully!");
      setEditingDoc(null);
      setEditDocFile(null);
    } catch (err) {
      setEditDocError(
        err.response?.data?.message ||
          "Unable to update document. Please verify the fields and try again."
      );
    } finally {
      setUpdatingDoc(false);
    }
  };

  const handleViewDocument = async (doc) => {
    const docId = doc.document_id || doc.id;
    setDocError("");
    setOpeningDocId(docId);
    try {
      const res = await documentAPI.getSignedUrl(docId);
      const signedUrl = res.data.url || res.data.signedUrl || res.data.data?.url;
      if (signedUrl) {
        window.open(signedUrl, "_blank", "noopener,noreferrer");
      } else {
        setDocError("Signed S3 URL was not returned by the server.");
      }
    } catch (err) {
      setDocError(
        err.response?.data?.message || "Could not generate secure document link."
      );
    } finally {
      setOpeningDocId(null);
    }
  };

  const handleSoftDelete = async (entityType, entityId, label) => {
    if (!isAdmin) return;
    const extraNote =
      entityType === "bill"
        ? "\n\nThis will also soft-delete its linked payments, visits, and documents. You can restore them later from the Recycle Bin."
        : "\n\nYou can restore it later from the Recycle Bin.";

    if (!window.confirm(`Soft-delete ${label}?${extraNote}`)) return;

    const key = `${entityType}-${entityId}`;
    setDeletingKey(key);

    try {
      const res = await adminRecordAPI.softDelete(entityType, entityId);
      const msg = res.data?.message || `${label} moved to Recycle Bin.`;

      if (entityType === "bill" && viewingCustomer) {
        handleBackToBills();
        setDetailSuccessMsg(msg);
        await loadCustomerBills(
          viewingCustomer.id,
          customerBillsSortBy,
          customerBillsPagination.page,
          customerBillsLimit
        );
      } else if (entityType === "payment" && selectedBill) {
        setPaymentSuccess(msg);
        await loadPaymentsForBill(getBillId(selectedBill));
      } else if (entityType === "visit" && selectedBill) {
        setVisitSuccess(msg);
        await loadVisitsForBill(getBillId(selectedBill));
      } else if (entityType === "document" && selectedBill) {
        const billId = getBillId(selectedBill);
        setDocSuccess(msg);
        const listRes = await documentAPI.listByBill(billId);
        const updatedDocs = listRes.data.documents || listRes.data.data || [];
        setDocuments(updatedDocs);
        setCustomerBills((prev) =>
          prev.map((b) =>
            getBillId(b) === billId ? { ...b, documents: updatedDocs } : b
          )
        );
      }
    } catch (err) {
      const errMsg =
        err.response?.data?.message || `Unable to delete ${entityType}.`;
      if (entityType === "payment") setPaymentError(errMsg);
      else if (entityType === "visit") setVisitError(errMsg);
      else if (entityType === "document") setDocError(errMsg);
      else setDocError(errMsg);
    } finally {
      setDeletingKey(null);
    }
  };

  const formatCurrency = (val) => {
    const num = Number(val || 0);
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(num);
  };

  const getStatusBadge = (bill) => {
    const amount = Number(bill?.amount || 0);
    const received = Number(bill?.received || 0);
    const status = (bill?.status || "").toLowerCase();

    if (status === "paid" || (amount > 0 && received >= amount)) {
      return (
        <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 text-[11px] font-medium">
          Paid
        </span>
      );
    }
    if (
      status === "partially_paid" ||
      status === "partial" ||
      (received > 0 && received < amount)
    ) {
      return (
        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-medium">
          Partially Paid
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[11px] font-medium">
        Pending
      </span>
    );
  };

  // SHARED ADDRESS FIELDS (TOWN + STATE/DISTRICT API DROPDOWNS)
  const renderAddressFields = (addressObj, onChangeAddress) => {
    const selectedState = addressObj.state || "";
    const selectedDistrict = addressObj.district || "";
    const districts = selectedState ? districtsCache[selectedState] || [] : [];
    const isLoadingDistricts =
      Boolean(selectedState) && loadingDistrictsState === selectedState;

    const stateOptions =
      selectedState && !statesList.includes(selectedState)
        ? [selectedState, ...statesList]
        : statesList;

    const districtOptions =
      selectedDistrict && !districts.includes(selectedDistrict)
        ? [selectedDistrict, ...districts]
        : districts;

    return (
      <div className="pt-1 border-t border-gray-100 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sentinel-dark">
            <MapPin className="h-3.5 w-3.5 text-sentinel-orange" />
            <span>Address (Optional)</span>
          </div>
          {locationError && (
            <span className="text-[11px] text-sentinel-danger">
              {locationError}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={addressObj.address_line1}
            onChange={(e) =>
              onChangeAddress({ ...addressObj, address_line1: e.target.value })
            }
            placeholder="Address Line 1 (e.g. GS Road)"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:border-sentinel-orange focus:outline-none"
          />

          <input
            type="text"
            value={addressObj.address_line2}
            onChange={(e) =>
              onChangeAddress({ ...addressObj, address_line2: e.target.value })
            }
            placeholder="Address Line 2 (e.g. Near ABC Mall)"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:border-sentinel-orange focus:outline-none"
          />

          <input
            type="text"
            value={addressObj.town}
            onChange={(e) =>
              onChangeAddress({ ...addressObj, town: e.target.value })
            }
            placeholder="Town (e.g. Guwahati)"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:border-sentinel-orange focus:outline-none"
          />

          <select
            value={selectedState}
            onChange={(e) => {
              const nextState = e.target.value;
              onChangeAddress({
                ...addressObj,
                state: nextState,
                district: "",
              });
              if (nextState) loadDistricts(nextState);
            }}
            disabled={loadingStates && stateOptions.length === 0}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-sentinel-dark focus:border-sentinel-orange focus:outline-none"
          >
            <option value="">
              {loadingStates ? "Loading states..." : "Select State / UT"}
            </option>
            {stateOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={selectedDistrict}
            onChange={(e) =>
              onChangeAddress({ ...addressObj, district: e.target.value })
            }
            disabled={!selectedState || isLoadingDistricts}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-sentinel-dark focus:border-sentinel-orange focus:outline-none disabled:bg-gray-100 disabled:text-gray-400"
          >
            <option value="">
              {!selectedState
                ? "Select State first"
                : isLoadingDistricts
                ? "Loading districts..."
                : "Select District"}
            </option>
            {districtOptions.map((dist) => (
              <option key={dist} value={dist}>
                {dist}
              </option>
            ))}
          </select>

          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={addressObj.pincode}
            onChange={(e) =>
              onChangeAddress({
                ...addressObj,
                pincode: e.target.value.replace(/\D/g, "").slice(0, 6),
              })
            }
            placeholder="Pincode (e.g. 781005)"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:border-sentinel-orange focus:outline-none"
          />
        </div>
      </div>
    );
  };

  //SHARED EDIT CUSTOMER MODAL
  const renderEditCustomerModal = () => {
    if (!editingCustomer) return null;

    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
            <h3 className="text-base font-bold text-sentinel-dark">
              Edit Customer #{editingCustomer.id}
            </h3>
            <button
              onClick={() => setEditingCustomer(null)}
              className="text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {editCustomerError && (
            <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{editCustomerError}</span>
            </div>
          )}

          <form onSubmit={handleUpdateCustomer} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-sentinel-dark">
                Customer / Organization Name *
              </label>
              <div className="mt-1 relative">
                <Building2 className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={editCustomerForm.customer_name}
                  onChange={(e) =>
                    setEditCustomerForm({
                      ...editCustomerForm,
                      customer_name: e.target.value,
                    })
                  }
                  className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-sentinel-dark">
                Contact Person Name *
              </label>
              <div className="mt-1 relative">
                <User className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={editCustomerForm.contact_person_name}
                  onChange={(e) =>
                    setEditCustomerForm({
                      ...editCustomerForm,
                      contact_person_name: e.target.value,
                    })
                  }
                  className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-sentinel-dark">
                Email Address (Optional)
              </label>
              <div className="mt-1 relative">
                <Mail className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  value={editCustomerForm.email}
                  onChange={(e) =>
                    setEditCustomerForm({
                      ...editCustomerForm,
                      email: e.target.value,
                    })
                  }
                  placeholder="account@gmail.com"
                  className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-sentinel-dark">
                Phone Number (Optional)
              </label>
              <div className="mt-1 relative">
                <Phone className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="tel"
                  inputMode="numeric"
                  value={editCustomerForm.phone_number}
                  onChange={(e) => {
                    const digitsOnly = e.target.value
                      .replace(/\D/g, "")
                      .slice(0, 10);
                    setEditCustomerForm({
                      ...editCustomerForm,
                      phone_number: digitsOnly,
                    });
                  }}
                  placeholder="9876543210"
                  className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-sentinel-dark">
                GST Number (Optional)
              </label>
              <div className="mt-1 relative">
                <Hash className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  maxLength={15}
                  value={editCustomerForm.gst_number}
                  onChange={(e) =>
                    setEditCustomerForm({
                      ...editCustomerForm,
                      gst_number: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder="e.g. 18ABCDE1234F1Z5"
                  className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono uppercase focus:border-sentinel-orange focus:outline-none"
                />
              </div>
            </div>

            {renderAddressFields(editCustomerForm.address, (nextAddr) =>
              setEditCustomerForm({ ...editCustomerForm, address: nextAddr })
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatingCustomer}
                className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {updatingCustomer ? "Updating..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // SHARED EXPORT CUSTOMER LEDGER MODAL
  const renderLedgerModal = () => {
    if (!ledgerCustomer) return null;

    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-md w-full p-6">
          <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-sentinel-dark flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-green-700" />
                <span>Export Customer Ledger</span>
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5">
                {ledgerCustomer.customer_name} • Downloads Excel (.xlsx) with Ledger & Visit sheets
              </p>
            </div>
            <button
              type="button"
              onClick={closeLedgerModal}
              disabled={exportingLedger}
              className="text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {ledgerError && (
            <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{ledgerError}</span>
            </div>
          )}

          <form onSubmit={handleExportLedger} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-sentinel-dark">
                Payment Status
              </label>
              <select
                value={ledgerFilters.status}
                onChange={(e) =>
                  setLedgerFilters({ ...ledgerFilters, status: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
              >
                <option value="all">All Bills</option>
                <option value="pending">Pending Only</option>
                <option value="partially_paid">Partially Paid Only</option>
                <option value="paid">Paid Only</option>
              </select>
            </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  From Date (Optional)
                </label>
                <div className="mt-1 relative">
                  <Calendar className="h-4 w-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="date"
                    max={
                      ledgerFilters.date_to && ledgerFilters.date_to < todayDate
                        ? ledgerFilters.date_to
                        : todayDate
                    }
                    value={ledgerFilters.date_from}
                    onChange={(e) =>
                      setLedgerFilters({
                        ...ledgerFilters,
                        date_from: e.target.value,
                      })
                    }
                    className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  To Date (Optional)
                </label>
                <div className="mt-1 relative">
                  <Calendar className="h-4 w-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="date"
                    min={ledgerFilters.date_from || undefined}
                    max={todayDate}
                    value={ledgerFilters.date_to}
                    onChange={(e) =>
                      setLedgerFilters({
                        ...ledgerFilters,
                        date_to: e.target.value,
                      })
                    }
                    className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>
              </div>
            </div>


            <p className="text-[11px] text-gray-500">
              Leave dates empty to export all active bills for this customer.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeLedgerModal}
                disabled={exportingLedger}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={exportingLedger}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-700 hover:bg-green-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {exportingLedger ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Downloading...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    <span>Download Excel</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // SHARED EDIT BILL MODAL (NO RECEIVED FIELD)
  const renderEditBillModal = () => {
    if (!editingBill) return null;

    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-md w-full p-6">
          <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-sentinel-dark">
                Edit Bill • {editingBill.bill_number}
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Payments received are managed separately under the Payments tab.
              </p>
            </div>
            <button
              onClick={() => setEditingBill(null)}
              className="text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {editBillError && (
            <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{editBillError}</span>
            </div>
          )}

          <form onSubmit={handleUpdateBill} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  Bill Number *
                </label>
                <div className="mt-1 relative">
                  <FileText className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={editBillForm.bill_number}
                    onChange={(e) =>
                      setEditBillForm({
                        ...editBillForm,
                        bill_number: e.target.value,
                      })
                    }
                    className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  Bill Date *
                </label>
                <div className="mt-1 relative">
                  <Calendar className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="date"
                    max={todayDate}
                    required
                    value={editBillForm.bill_date}
                    onChange={(e) =>
                      setEditBillForm({
                        ...editBillForm,
                        bill_date: e.target.value,
                      })
                    }
                    className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-sentinel-dark">
                Total Amount (₹) *
              </label>
              <div className="mt-1 relative">
                <IndianRupee className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={editBillForm.amount}
                  onChange={(e) =>
                    setEditBillForm({ ...editBillForm, amount: e.target.value })
                  }
                  className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-gray-500 mt-1">
                Received so far:{" "}
                <span className="font-mono font-semibold text-green-700">
                  {formatCurrency(editingBill.received)}
                </span>
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-sentinel-dark">
                Remarks / Release Order Note
              </label>
              <textarea
                rows={2}
                value={editBillForm.remarks}
                onChange={(e) =>
                  setEditBillForm({ ...editBillForm, remarks: e.target.value })
                }
                placeholder="Optional RO number, edition details, or follow-up notes..."
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingBill(null)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatingBill}
                className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {updatingBill ? "Updating..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // VISIT DOCUMENTS MODAL
  const renderVisitDocsModal = () => {
    if (!activeVisitForDocs) return null;

    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-4xl w-full p-6 max-h-[88vh] flex flex-col">
          <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4 shrink-0">
            <div>
              <h3 className="text-base font-bold text-sentinel-dark flex items-center gap-2">
                <Paperclip className="h-4 w-4 text-sentinel-orange" />
                <span>
                  Visit Documents • {activeVisitForDocs.visitor_person_name}
                </span>
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5">
                {selectedBill?.bill_number
                  ? `Bill No. ${selectedBill.bill_number} • `
                  : ""}
                Visit Date:{" "}
                {activeVisitForDocs.visit_date
                  ? new Date(activeVisitForDocs.visit_date).toLocaleDateString(
                      "en-IN"
                    )
                  : "—"}
                {" • "}Max 10 MB (PDF, JPG, PNG, WebP, DOC, DOCX, XLS, XLSX)
              </p>
            </div>
            <button
              type="button"
              onClick={closeVisitDocsModal}
              disabled={uploadingVisitDoc || updatingVisitDoc}
              className="text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT: Attached Visit Documents */}
            <div className="lg:col-span-7 p-4 rounded-xl bg-gray-50/70 border border-gray-200">
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-600 mb-3">
                Attached Files ({visitDocs.length})
              </h4>

              {loadingVisitDocs ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading visit documents...</span>
                </div>
              ) : visitDocs.length === 0 ? (
                <div className="py-10 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-lg bg-white">
                  No documents attached to this visit yet.
                </div>
              ) : (
                <ul className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {visitDocs.map((doc) => {
                    const docId = doc.id ?? doc.document_id;
                    const sizeText = formatFileSize(doc.file_size);
                    return (
                      <li
                        key={docId}
                        className="p-3 rounded-lg border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 hover:border-sentinel-orange/50 transition"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FileText className="h-4 w-4 text-sentinel-orange shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-sentinel-dark truncate">
                              {doc.document_name ||
                                doc.original_file_name ||
                                `Document #${docId}`}
                            </div>
                            <div className="text-[11px] text-gray-400">
                              {[
                                doc.document_date
                                  ? new Date(
                                      doc.document_date
                                    ).toLocaleDateString("en-IN")
                                  : "",
                                sizeText,
                                doc.uploaded_by_name
                                  ? `By ${doc.uploaded_by_name}`
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" • ") || "Stored in AWS S3"}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditVisitDocModal(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-medium text-sentinel-dark cursor-pointer"
                          >
                            <Pencil className="h-3 w-3 text-sentinel-orange" />
                            <span>Edit</span>
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                openHistoryModal(
                                  "visit-document",
                                  docId,
                                  doc.document_name ||
                                    doc.original_file_name ||
                                    `Visit Document #${docId}`
                                )
                              }
                              title="View Visit Document History"
                              className="inline-flex items-center justify-center p-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-sentinel-dark cursor-pointer"
                            >
                              <History className="h-3.5 w-3.5 text-sentinel-orange" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleViewVisitDoc(doc)}
                            disabled={openingVisitDocId === docId}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sentinel-dark text-white text-xs font-medium hover:bg-gray-800 disabled:opacity-50 cursor-pointer"
                          >
                            <span>
                              {openingVisitDocId === docId
                                ? "Opening..."
                                : "View"}
                            </span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteVisitDoc(doc)}
                              disabled={
                                deletingKey === `visit-document-${docId}`
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* RIGHT: Upload Visit Document Form */}
            <div className="lg:col-span-5 space-y-3">
              <form
                onSubmit={handleUploadVisitDoc}
                className="p-4 rounded-xl bg-gray-50 border border-dashed border-gray-300 space-y-3"
              >
                <div className="text-xs font-bold text-sentinel-dark">
                  Upload Visit Proof / Document
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-gray-700 mb-1">
                    Document Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={visitDocName}
                    onChange={(e) => setVisitDocName(e.target.value)}
                    placeholder="e.g. Visit proof / Acknowledgement"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs focus:border-sentinel-orange focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-gray-700 mb-1">
                    Document Date *
                  </label>
                  <input
                    type="date"
                    max={todayDate}
                    required
                    value={visitDocDate}
                    onChange={(e) => setVisitDocDate(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs focus:border-sentinel-orange focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-gray-700 mb-1">
                    Select File (max 10 MB) *
                  </label>
                  <input
                    id="visit-s3-doc-input"
                    type="file"
                    required
                    accept={VISIT_DOC_ACCEPT}
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setVisitDocError("");
                      if (file) {
                        const fileErr = validateVisitDocFile(file);
                        if (fileErr) {
                          setVisitDocError(fileErr);
                          setVisitDocFile(null);
                          e.target.value = "";
                          return;
                        }
                        if (!visitDocName) {
                          setVisitDocName(file.name.replace(/\.[^/.]+$/, ""));
                        }
                      }
                      setVisitDocFile(file);
                    }}
                    className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-sentinel-dark file:text-white hover:file:bg-gray-800 cursor-pointer"
                  />
                </div>

                <button
                  type="submit"
                  disabled={
                    !visitDocFile ||
                    !visitDocName.trim() ||
                    !visitDocDate ||
                    uploadingVisitDoc
                  }
                  className="w-full py-2.5 px-4 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {uploadingVisitDoc ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Uploading to AWS S3...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      <span>Upload Visit Document</span>
                    </>
                  )}
                </button>
              </form>

              {visitDocSuccess && (
                <div className="p-3 rounded-lg bg-green-50 border border-green-300 flex items-center gap-2 text-xs text-green-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{visitDocSuccess}</span>
                </div>
              )}

              {visitDocError && (
                <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{visitDocError}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // EDIT VISIT DOCUMENT SUB-MODAL
  const renderEditVisitDocModal = () => {
    if (!editingVisitDoc) return null;

    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-60">
        <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-md w-full p-6">
          <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-sentinel-dark">
                Edit Visit Document
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Update details or optionally replace the file (max 10 MB).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingVisitDoc(null)}
              disabled={updatingVisitDoc}
              className="text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {editVisitDocError && (
            <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{editVisitDocError}</span>
            </div>
          )}

          <form onSubmit={handleUpdateVisitDoc} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-sentinel-dark mb-1">
                Document Name *
              </label>
              <input
                type="text"
                required
                value={editVisitDocForm.document_name}
                onChange={(e) =>
                  setEditVisitDocForm({
                    ...editVisitDocForm,
                    document_name: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-sentinel-dark mb-1">
                Document Date *
              </label>
              <input
                type="date"
                max={todayDate}
                required
                value={editVisitDocForm.document_date}
                onChange={(e) =>
                  setEditVisitDocForm({
                    ...editVisitDocForm,
                    document_date: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-sentinel-dark mb-1">
                Replace File (Optional)
              </label>
              <input
                type="file"
                accept={VISIT_DOC_ACCEPT}
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setEditVisitDocError("");
                  if (file) {
                    const fileErr = validateVisitDocFile(file);
                    if (fileErr) {
                      setEditVisitDocError(fileErr);
                      setEditVisitDocFile(null);
                      e.target.value = "";
                      return;
                    }
                  }
                  setEditVisitDocFile(file);
                }}
                className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-sentinel-dark file:text-white hover:file:bg-gray-800 cursor-pointer"
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Leave empty to keep the existing S3 file unchanged.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingVisitDoc(null)}
                disabled={updatingVisitDoc}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatingVisitDoc}
                className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {updatingVisitDoc ? "Updating..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // 3RD : DEDICATED BILL DETAILS WITH TABS (PAYMENTS, VISITS, DOCUMENTS)
  if (viewingCustomer && selectedBill) {
    const remainingPending = getBillPending(selectedBill);
    const maxEditableAmount = editingPayment
      ? round2(remainingPending + Number(editingPayment.amount || 0))
      : remainingPending;

    const billTabs = [
      {
        id: "payments",
        label: "Payments",
        count: payments.length,
        icon: CreditCard,
      },
      {
        id: "visits",
        label: "Visits",
        count: visits.length,
        icon: MapPin,
      },
      {
        id: "documents",
        label: "Documents",
        count: documents.length,
        icon: Paperclip,
      },
    ];

    return (
      <div className="space-y-6">
        {/* Breadcrumb Trail */}
        <nav className="flex items-center gap-1.5 text-xs text-gray-500 flex-wrap">
          <button
            type="button"
            onClick={handleBackToCustomers}
            className="hover:text-sentinel-orange transition cursor-pointer"
          >
            Customers
          </button>
          <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
          <button
            type="button"
            onClick={handleBackToBills}
            className="hover:text-sentinel-orange transition cursor-pointer"
          >
            {viewingCustomer.customer_name}
          </button>
          <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
          <span className="font-semibold text-sentinel-dark font-mono">
            {selectedBill.bill_number}
          </span>
        </nav>

        {/* Top Back Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBackToBills}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-sentinel-dark transition cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Bills</span>
            </button>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl font-bold text-sentinel-dark">
                  Bill Details • {selectedBill.bill_number}
                </h1>
                {getStatusBadge(selectedBill)}
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Bill No. {selectedBill.bill_number} •{" "}
                {selectedBill.customer_name || viewingCustomer.customer_name}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => openEditBillModal(selectedBill)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-sentinel-dark transition cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5 text-sentinel-orange" />
              <span>Edit Bill</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() =>
                  openHistoryModal(
                    "bill",
                    getBillId(selectedBill),
                    `Bill ${selectedBill.bill_number}`
                  )
                }
                title="View Bill History"
                className="inline-flex items-center justify-center p-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-sentinel-dark transition cursor-pointer"
              >
                <History className="h-4 w-4 text-sentinel-orange" />
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() =>
                  handleSoftDelete(
                    "bill",
                    getBillId(selectedBill),
                    `Bill ${selectedBill.bill_number}`
                  )
                }
                disabled={deletingKey === `bill-${getBillId(selectedBill)}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 transition disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {deletingKey === `bill-${getBillId(selectedBill)}`
                    ? "Deleting..."
                    : "Delete Bill"}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={openAddVisitModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-sentinel-dark transition cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5 text-sentinel-orange" />
              <span>Log Visit</span>
            </button>

            <button
              type="button"
              onClick={openAddPaymentModal}
              disabled={remainingPending <= 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{remainingPending <= 0 ? "Fully Paid" : "Add Payment"}</span>
            </button>
          </div>
        </div>

        {detailSuccessMsg && (
          <div className="p-3 rounded-lg bg-green-50 border border-green-300 flex items-center justify-between text-xs text-green-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{detailSuccessMsg}</span>
            </div>
            <button
              onClick={() => setDetailSuccessMsg("")}
              className="cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main Bill Summary Card */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-5">
          {/* Financial & Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-lg bg-gray-50 border border-gray-200">
              <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                <IndianRupee className="h-3.5 w-3.5" />
                <span>Total Amount</span>
              </div>
              <div className="mt-1 text-sm font-bold font-mono text-sentinel-dark">
                {formatCurrency(selectedBill.amount)}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-green-50 border border-green-200">
              <div className="flex items-center gap-1.5 text-[11px] text-green-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Received</span>
              </div>
              <div className="mt-1 text-sm font-bold font-mono text-green-800">
                {formatCurrency(selectedBill.received)}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200">
              <div className="flex items-center gap-1.5 text-[11px] text-red-700">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>Pending Due</span>
              </div>
              <div className="mt-1 text-sm font-bold font-mono text-red-800">
                {formatCurrency(remainingPending)}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-gray-50 border border-gray-200">
              <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                <Calendar className="h-3.5 w-3.5" />
                <span>Bill Date</span>
              </div>
              <div className="mt-1 text-sm font-bold text-sentinel-dark">
                {selectedBill.bill_date
                  ? new Date(selectedBill.bill_date).toLocaleDateString("en-IN")
                  : "—"}
              </div>
            </div>
          </div>

          {/* Remarks Box */}
          <div className="p-3.5 rounded-lg bg-amber-50/60 border border-amber-200">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 mb-1">
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Remarks / Release Order Note</span>
            </div>
            <p className="text-xs text-gray-800 whitespace-pre-wrap">
              {selectedBill.remarks ||
                selectedBill.remark ||
                "No remarks recorded for this bill."}
            </p>
          </div>
        </div>

        {/*TABBED WORKSPACE (PAYMENTS, VISITS, DOCUMENTS)*/}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          {/* Tab Header Bar */}
          <div className="px-4 sm:px-6 border-b border-gray-200 bg-gray-50/60 flex items-center gap-1 sm:gap-2 overflow-x-auto">
            {billTabs.map(({ id, label, count, icon: Icon }) => {
              const isActive = activeBillTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveBillTab(id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-3.5 text-xs font-semibold border-b-2 whitespace-nowrap transition cursor-pointer ${
                    isActive
                      ? "border-sentinel-orange text-sentinel-dark bg-white"
                      : "border-transparent text-gray-500 hover:text-sentinel-dark hover:bg-gray-100/70"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
                      isActive ? "text-sentinel-orange" : "text-gray-400"
                    }`}
                  />
                  <span>{label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive
                        ? "bg-orange-100 text-sentinel-orange"
                        : "bg-gray-200/80 text-gray-600"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: PAYMENTS */}
          {activeBillTab === "payments" && (
            <div className="p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Payment History ({payments.length})
                  </h2>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Every recorded installment automatically recalculates bill received,
                    pending due, and payment status.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openAddPaymentModal}
                  disabled={remainingPending <= 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    {remainingPending <= 0 ? "Bill Fully Paid" : "Record Payment"}
                  </span>
                </button>
              </div>

              {paymentSuccess && (
                <div className="p-3 rounded-lg bg-green-50 border border-green-300 flex items-center justify-between text-xs text-green-800">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{paymentSuccess}</span>
                  </div>
                  <button
                    onClick={() => setPaymentSuccess("")}
                    className="cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {paymentError && (
                <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{paymentError}</span>
                </div>
              )}

              {loadingPayments ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading payment records...</span>
                </div>
              ) : payments.length === 0 ? (
                <div className="py-10 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-lg bg-gray-50/50">
                  No payments recorded for this bill yet.
                </div>
              ) : (
                <div className="overflow-x-auto border border-gray-200 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase text-gray-500">
                        <th className="py-2.5 px-3.5">Payment Date</th>
                        <th className="py-2.5 px-3.5 text-right">Amount</th>
                        <th className="py-2.5 px-3.5">Mode</th>
                        <th className="py-2.5 px-3.5">Bank</th>
                        <th className="py-2.5 px-3.5">Reference / UTR ID</th>
                        <th className="py-2.5 px-3.5">Remarks</th>
                        <th className="py-2.5 px-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {payments.map((payment) => (
                        <tr key={payment.id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-3.5 whitespace-nowrap text-gray-700">
                            {payment.payment_date
                              ? new Date(payment.payment_date).toLocaleDateString(
                                  "en-IN"
                                )
                              : "—"}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-green-700 whitespace-nowrap">
                            {formatCurrency(payment.amount)}
                          </td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            {payment.payment_mode ? (
                              <span className="px-2 py-0.5 rounded-full bg-gray-100 text-sentinel-dark text-[11px] font-medium">
                                {payment.payment_mode}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-gray-600">
                            {payment.bank_name || "—"}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono text-gray-700 whitespace-nowrap">
                            {payment.payment_reference_id || "—"}
                          </td>
                          <td
                            className="py-2.5 px-3.5 text-gray-600 max-w-xs truncate"
                            title={payment.remarks || ""}
                          >
                            {payment.remarks || "—"}
                          </td>
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditPaymentModal(payment)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark transition cursor-pointer"
                            >
                              <Pencil className="h-3 w-3 text-sentinel-orange" />
                              <span>Edit</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  openHistoryModal(
                                    "payment",
                                    payment.id,
                                    `Payment #${payment.id}`
                                  )
                                }
                                title="View Payment History"
                                className="ml-1.5 inline-flex items-center justify-center p-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-sentinel-dark transition cursor-pointer"
                              >
                                <History className="h-3.5 w-3.5 text-sentinel-orange" />
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSoftDelete(
                                    "payment",
                                    payment.id,
                                    `Payment #${payment.id}`
                                  )
                                }
                                disabled={deletingKey === `payment-${payment.id}`}
                                className="ml-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[11px] font-semibold text-red-700 transition disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Delete</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: VISITS */}
          {activeBillTab === "visits" && (
            <div className="p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Follow-up Visit Log ({visits.length})
                  </h2>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Track office or client visits made for bill follow-up and recovery.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openAddVisitModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold transition cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Log Visit</span>
                </button>
              </div>

              {visitSuccess && (
                <div className="p-3 rounded-lg bg-green-50 border border-green-300 flex items-center justify-between text-xs text-green-800">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{visitSuccess}</span>
                  </div>
                  <button
                    onClick={() => setVisitSuccess("")}
                    className="cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {visitError && (
                <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{visitError}</span>
                </div>
              )}

              {loadingVisits ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading visit records...</span>
                </div>
              ) : visits.length === 0 ? (
                <div className="py-10 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-lg bg-gray-50/50">
                  No visits logged for this bill yet. Click <strong>Log Visit</strong>{" "}
                  to record a follow-up visit.
                </div>
              ) : (
                <div className="overflow-x-auto border border-gray-200 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase text-gray-500">
                        <th className="py-2.5 px-3.5">Visit Date</th>
                        <th className="py-2.5 px-3.5">Visitor Name</th>
                        <th className="py-2.5 px-3.5">Met With</th>
                        <th className="py-2.5 px-3.5">Remarks</th>
                        <th className="py-2.5 px-3.5">Last Updated</th>
                        <th className="py-2.5 px-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {visits.map((visit) => (
                        <tr key={visit.id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-3.5 whitespace-nowrap font-medium text-sentinel-dark">
                            {visit.visit_date
                              ? new Date(visit.visit_date).toLocaleDateString("en-IN")
                              : "—"}
                          </td>
                          <td className="py-2.5 px-3.5 font-semibold text-sentinel-dark whitespace-nowrap">
                            {visit.visitor_person_name}
                          </td>
                          <td className="py-2.5 px-3.5">
                            {visit.meet_with ||
                            visit.designation ||
                            visit.contact_number ? (
                              <div className="space-y-0.5">
                                {visit.meet_with && (
                                  <div className="font-medium text-sentinel-dark">
                                    {visit.meet_with}
                                  </div>
                                )}
                                {visit.designation && (
                                  <div className="text-[11px] text-gray-500">
                                    {visit.designation}
                                  </div>
                                )}
                                {visit.contact_number && (
                                  <div className="text-[11px] font-mono text-gray-600">
                                    {visit.contact_number}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-gray-600 max-w-md whitespace-pre-wrap">
                            {visit.remarks || visit.remarks_2 ? (
                              <div className="space-y-1">
                                {visit.remarks && <div>{visit.remarks}</div>}
                                {visit.remarks_2 && (
                                  <div className="text-[11px] text-gray-500 border-t border-gray-100 pt-1">
                                    <span className="font-semibold text-gray-600">
                                      Remarks 2:{" "}
                                    </span>
                                    {visit.remarks_2}
                                  </div>
                                )}
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-[11px] text-gray-400 whitespace-nowrap">
                            {visit.updated_at
                              ? new Date(visit.updated_at).toLocaleString("en-IN")
                              : visit.created_at
                              ? new Date(visit.created_at).toLocaleString("en-IN")
                              : "—"}
                          </td>
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditVisitModal(visit)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark transition cursor-pointer"
                            >
                              <Pencil className="h-3 w-3 text-sentinel-orange" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openVisitDocsModal(visit)}
                              title="Visit Documents"
                              className="ml-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark transition cursor-pointer"
                            >
                              <Paperclip className="h-3 w-3 text-sentinel-orange" />
                              <span>Docs</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  openHistoryModal(
                                    "visit",
                                    visit.id,
                                    `Visit #${visit.id}`
                                  )
                                }
                                title="View Visit History"
                                className="ml-1.5 inline-flex items-center justify-center p-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-sentinel-dark transition cursor-pointer"
                              >
                                <History className="h-3.5 w-3.5 text-sentinel-orange" />
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSoftDelete(
                                    "visit",
                                    visit.id,
                                    `Visit #${visit.id}`
                                  )
                                }
                                disabled={deletingKey === `visit-${visit.id}`}
                                className="ml-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[11px] font-semibold text-red-700 transition disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Delete</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: S3 DOCUMENTS */}
          {activeBillTab === "documents" && (
            <div className="p-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* LEFT SIDE: Attached Files */}
                <div className="lg:col-span-7 p-4 rounded-xl bg-gray-50/70 border border-gray-200 flex flex-col">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-600">
                      Attached Files ({documents.length})
                    </h4>
                  </div>

                  {loadingDocs ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-500">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Loading S3 documents...</span>
                    </div>
                  ) : documents.length === 0 ? (
                    <div className="py-10 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-lg bg-white">
                      No files uploaded for this bill yet.
                    </div>
                  ) : (
                    <ul className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {documents.map((doc) => {
                        const docId = doc.document_id || doc.id;
                        return (
                          <li
                            key={docId}
                            className="p-3 rounded-lg border border-gray-200 bg-white flex items-center justify-between gap-3 hover:border-sentinel-orange/50 transition"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileText className="h-4 w-4 text-sentinel-orange shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-sentinel-dark truncate">
                                  {doc.document_name ||
                                    doc.file_name ||
                                    doc.original_name ||
                                    `Document #${docId}`}
                                </div>
                                <div className="text-[11px] text-gray-400">
                                  {doc.document_date
                                    ? new Date(doc.document_date).toLocaleDateString(
                                        "en-IN"
                                      )
                                    : doc.created_at
                                    ? new Date(doc.created_at).toLocaleDateString(
                                        "en-IN"
                                      )
                                    : "Stored in AWS S3"}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditDocModal(doc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-medium text-sentinel-dark cursor-pointer"
                              >
                                <Pencil className="h-3 w-3 text-sentinel-orange" />
                                <span>Edit</span>
                              </button>

                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openHistoryModal(
                                      "document",
                                      docId,
                                      doc.document_name || `Document #${docId}`
                                    )
                                  }
                                  title="View Document History"
                                  className="inline-flex items-center justify-center p-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-sentinel-dark cursor-pointer"
                                >
                                  <History className="h-3.5 w-3.5 text-sentinel-orange" />
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleViewDocument(doc)}
                                disabled={openingDocId === docId}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sentinel-dark text-white text-xs font-medium hover:bg-gray-800 disabled:opacity-50 cursor-pointer"
                              >
                                <span>
                                  {openingDocId === docId ? "Opening..." : "View"}
                                </span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </button>

                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSoftDelete(
                                      "document",
                                      docId,
                                      doc.document_name || `Document #${docId}`
                                    )
                                  }
                                  disabled={deletingKey === `document-${docId}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700 disabled:opacity-50 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* RIGHT SIDE: Upload Form */}
                <div className="lg:col-span-5 space-y-3">
                  <form
                    onSubmit={handleUploadDocument}
                    className="p-4 rounded-xl bg-gray-50 border border-dashed border-gray-300 space-y-3"
                  >
                    <div className="text-xs font-bold text-sentinel-dark">
                      Upload Invoice, Release Order, or Tear Sheet
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-gray-700 mb-1">
                        Document Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={docName}
                        onChange={(e) => setDocName(e.target.value)}
                        placeholder="e.g. Release Order / Tear Sheet"
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs focus:border-sentinel-orange focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-gray-700 mb-1">
                        Document Date *
                      </label>
                      <input
                        type="date"
                        max={todayDate}
                        required
                        value={docDate}
                        onChange={(e) => setDocDate(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs focus:border-sentinel-orange focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-gray-700 mb-1">
                        Select File (PDF / Image) *
                      </label>
                      <input
                        id="cust-s3-doc-input"
                        type="file"
                        required
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          setSelectedFile(file);
                          if (file && !docName) {
                            setDocName(file.name.replace(/\.[^/.]+$/, ""));
                          }
                        }}
                        className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-sentinel-dark file:text-white hover:file:bg-gray-800 cursor-pointer"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={
                        !selectedFile || !docName.trim() || !docDate || uploadingDoc
                      }
                      className="w-full py-2.5 px-4 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      {uploadingDoc ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Uploading to AWS S3...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="h-4 w-4" />
                          <span>Upload Document</span>
                        </>
                      )}
                    </button>
                  </form>

                  {docSuccess && (
                    <div className="p-3 rounded-lg bg-green-50 border border-green-300 flex items-center gap-2 text-xs text-green-800">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{docSuccess}</span>
                    </div>
                  )}

                  {docError && (
                    <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{docError}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ADD / EDIT PAYMENT MODAL */}
        {showPaymentModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-sentinel-dark">
                    {editingPayment
                      ? `Edit Payment #${editingPayment.id}`
                      : `Add Payment • ${selectedBill.bill_number}`}
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Max allowed amount:{" "}
                    <span className="font-mono font-semibold text-sentinel-dark">
                      {formatCurrency(maxEditableAmount)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closePaymentModal}
                  disabled={savingPayment}
                  className="text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {paymentModalError && (
                <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{paymentModalError}</span>
                </div>
              )}

              <form onSubmit={handleSavePayment} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-sentinel-dark">
                      Payment Date *
                    </label>
                    <div className="mt-1 relative">
                      <Calendar className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                      <input
                        type="date"
                        max={todayDate}
                        required
                        value={paymentForm.payment_date}
                        onChange={(e) =>
                          setPaymentForm({
                            ...paymentForm,
                            payment_date: e.target.value,
                          })
                        }
                        className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-sentinel-dark">
                      Amount (₹) *
                    </label>
                    <div className="mt-1 relative">
                      <IndianRupee className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={maxEditableAmount > 0 ? maxEditableAmount : undefined}
                        required
                        value={paymentForm.amount}
                        onChange={(e) =>
                          setPaymentForm({ ...paymentForm, amount: e.target.value })
                        }
                        placeholder="15000"
                        className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-sentinel-dark">
                      Payment Mode
                    </label>
                    <select
                      value={paymentForm.payment_mode}
                      onChange={(e) =>
                        setPaymentForm({
                          ...paymentForm,
                          payment_mode: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                    >
                      <option value="">Select mode (optional)</option>
                      {PAYMENT_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode}
                        </option>
                      ))}
                      {paymentForm.payment_mode &&
                        !PAYMENT_MODES.includes(paymentForm.payment_mode) && (
                          <option value={paymentForm.payment_mode}>
                            {paymentForm.payment_mode}
                          </option>
                        )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-sentinel-dark">
                      Bank Name
                    </label>
                    <div className="mt-1 relative">
                      <Landmark className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={paymentForm.bank_name}
                        onChange={(e) =>
                          setPaymentForm({
                            ...paymentForm,
                            bank_name: e.target.value,
                          })
                        }
                        placeholder="e.g. State Bank of India"
                        className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-sentinel-dark">
                    Payment Reference / UTR ID
                  </label>
                  <div className="mt-1 relative">
                    <Hash className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={paymentForm.payment_reference_id}
                      onChange={(e) =>
                        setPaymentForm({
                          ...paymentForm,
                          payment_reference_id: e.target.value,
                        })
                      }
                      placeholder="e.g. NEFT202612190001"
                      className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-sentinel-dark">
                    Remarks
                  </label>
                  <textarea
                    rows={2}
                    value={paymentForm.remarks}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, remarks: e.target.value })
                    }
                    placeholder="Optional payment note or installment description..."
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={closePaymentModal}
                    disabled={savingPayment}
                    className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPayment}
                    className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {savingPayment
                      ? "Saving..."
                      : editingPayment
                      ? "Update Payment"
                      : "Save Payment"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ADD / EDIT VISIT MODAL */}
        {showVisitModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-sentinel-dark">
                    {editingVisit
                      ? `Edit Visit #${editingVisit.id}`
                      : `Log Visit • ${selectedBill.bill_number}`}
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Record office or client visits related to this bill.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeVisitModal}
                  disabled={savingVisit}
                  className="text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {visitModalError && (
                <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{visitModalError}</span>
                </div>
              )}

              <form onSubmit={handleSaveVisit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-sentinel-dark">
                      Visitor Name *
                    </label>
                    <div className="mt-1 relative">
                      <User className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        value={visitForm.visitor_person_name}
                        onChange={(e) =>
                          setVisitForm({
                            ...visitForm,
                            visitor_person_name: e.target.value,
                          })
                        }
                        placeholder="e.g. Rahul Sharma"
                        className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-sentinel-dark">
                      Visit Date *
                    </label>
                    <div className="mt-1 relative">
                      <Calendar className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                      <input
                        type="date"
                        max={todayDate}
                        required
                        value={visitForm.visit_date}
                        onChange={(e) =>
                          setVisitForm({ ...visitForm, visit_date: e.target.value })
                        }
                        className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-sentinel-dark">
                      Meet With (Optional)
                    </label>
                    <div className="mt-1 relative">
                      <User className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={visitForm.meet_with}
                        onChange={(e) =>
                          setVisitForm({ ...visitForm, meet_with: e.target.value })
                        }
                        placeholder="e.g. Amit Kumar"
                        className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-sentinel-dark">
                      Designation (Optional)
                    </label>
                    <input
                      type="text"
                      value={visitForm.designation}
                      onChange={(e) =>
                        setVisitForm({ ...visitForm, designation: e.target.value })
                      }
                      placeholder="e.g. General Manager"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-sentinel-dark">
                    Contact Number (Optional)
                  </label>
                  <div className="mt-1 relative">
                    <Phone className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                    <input
                      type="tel"
                      maxLength={20}
                      value={visitForm.contact_number}
                      onChange={(e) =>
                        setVisitForm({
                          ...visitForm,
                          contact_number: e.target.value,
                        })
                      }
                      placeholder="e.g. 9876543210"
                      className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-sentinel-dark">
                    Visit Remarks (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={visitForm.remarks}
                    onChange={(e) =>
                      setVisitForm({ ...visitForm, remarks: e.target.value })
                    }
                    placeholder="e.g. Met accounts officer regarding pending payment."
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-sentinel-dark">
                    Additional Remarks (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={visitForm.remarks_2}
                    onChange={(e) =>
                      setVisitForm({ ...visitForm, remarks_2: e.target.value })
                    }
                    placeholder="e.g. Follow-up meeting required next week."
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={closeVisitModal}
                    disabled={savingVisit}
                    className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingVisit}
                    className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {savingVisit
                      ? "Saving..."
                      : editingVisit
                      ? "Update Visit"
                      : "Save Visit"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* EDIT S3 DOCUMENT MODAL */}
        {editingDoc && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-60">
            <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-md w-full p-6">
              <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-sentinel-dark">
                    Edit S3 Document
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Update metadata or optionally replace the file in AWS S3.
                  </p>
                </div>
                <button
                  onClick={() => setEditingDoc(null)}
                  className="text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {editDocError && (
                <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{editDocError}</span>
                </div>
              )}

              <form onSubmit={handleUpdateDocument} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-sentinel-dark mb-1">
                    Document Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editDocForm.document_name}
                    onChange={(e) =>
                      setEditDocForm({
                        ...editDocForm,
                        document_name: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-sentinel-dark mb-1">
                    Document Date *
                  </label>
                  <input
                    type="date"
                    max={todayDate}
                    required
                    value={editDocForm.document_date}
                    onChange={(e) =>
                      setEditDocForm({
                        ...editDocForm,
                        document_date: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-sentinel-dark mb-1">
                    Replace File (Optional)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setEditDocFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-sentinel-dark file:text-white hover:file:bg-gray-800 cursor-pointer"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Leave empty to keep the current S3 file unchanged.
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingDoc(null)}
                    className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updatingDoc}
                    className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {updatingDoc ? "Updating..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {renderVisitDocsModal()}
        {renderEditVisitDocModal()}
        {renderEditBillModal()}
        {renderHistoryModal()}
      </div>
    );
  }

  // 2ND: CUSTOMER BILLS LIST VIEW
  if (viewingCustomer) {
    const totalCustomerBills = customerBillsPagination.total;
    const totalCustomerBillsPages = customerBillsPagination.totalPages;
    const customerContactMeta = [
      viewingCustomer.contact_person_name,
      viewingCustomer.phone_number,
      viewingCustomer.email,
    ]
      .filter(Boolean)
      .join(" • ");
    const customerAddressLines = formatAddressLines(viewingCustomer.address);
    const customerTotalPending =
      viewingCustomer.total_pending_amount !== undefined &&
      viewingCustomer.total_pending_amount !== null
        ? Number(viewingCustomer.total_pending_amount)
        : round2(
            customerBills.reduce((sum, bill) => sum + getBillPending(bill), 0)
          );

    return (
      <div className="space-y-6">
        {/* Breadcrumb Trail */}
        <nav className="flex items-center gap-1.5 text-xs text-gray-500">
          <button
            type="button"
            onClick={handleBackToCustomers}
            className="hover:text-sentinel-orange transition cursor-pointer"
          >
            Customers
          </button>
          <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
          <span className="font-semibold text-sentinel-dark">
            {viewingCustomer.customer_name}
          </span>
        </nav>

        {/* Top Back Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={handleBackToCustomers}
              className="mt-0.5 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-sentinel-dark transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
            <div>
              <h1 className="text-xl font-bold text-sentinel-dark">
                {viewingCustomer.customer_name}
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">
                {customerContactMeta || "—"}
              </p>
              {viewingCustomer.gst_number && (
                <p className="text-xs text-sentinel-dark mt-1 font-mono">
                  <span className="font-sans font-semibold text-gray-500">
                    GSTIN:{" "}
                  </span>
                  {viewingCustomer.gst_number}
                </p>
              )}
            </div>
          </div>

          {/* Address & Total Pending */}
          <div className="lg:mr-auto flex flex-wrap items-center gap-2.5">
            {customerAddressLines.length > 0 && (
              <div className="flex items-start gap-2 text-xs text-gray-600 bg-white border border-gray-200 rounded-lg px-3.5 py-2 max-w-md">
                <MapPin className="h-4 w-4 text-sentinel-orange shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  {customerAddressLines.map((line, idx) => (
                    <div key={idx}>{line}</div>
                  ))}
                </div>
              </div>
            )}

            <div
              className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 ${
                customerTotalPending > 0
                  ? "bg-red-50 border-red-200"
                  : "bg-green-50 border-green-200"
              }`}
            >
              <AlertCircle
                className={`h-4 w-4 shrink-0 ${
                  customerTotalPending > 0 ? "text-red-600" : "text-green-600"
                }`}
              />
              <div className="leading-tight">
                <div
                  className={`text-[10px] font-semibold uppercase tracking-wider ${
                    customerTotalPending > 0 ? "text-red-700" : "text-green-700"
                  }`}
                >
                  Total Pending
                </div>
                <div
                  className={`text-sm font-bold font-mono ${
                    customerTotalPending > 0 ? "text-red-800" : "text-green-800"
                  }`}
                >
                  {formatCurrency(customerTotalPending)}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => openEditCustomerModal(viewingCustomer)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-sentinel-dark transition cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5 text-sentinel-orange" />
              <span>Edit Customer</span>
            </button>

            <button
              type="button"
              onClick={() => openLedgerModal(viewingCustomer)}
              title="Export Customer Ledger (Excel)"
              aria-label="Export Customer Ledger (Excel)"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:bg-green-50 text-xs font-semibold text-green-700 transition cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export</span>
            </button>


            {isAdmin && (
              <button
                type="button"
                onClick={() =>
                  openHistoryModal(
                    "customer",
                    viewingCustomer.id,
                    viewingCustomer.customer_name
                  )
                }
                title="View Customer History"
                className="inline-flex items-center justify-center p-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-sentinel-dark transition cursor-pointer"
              >
                <History className="h-4 w-4 text-sentinel-orange" />
              </button>
            )}

            <button
              type="button"
              onClick={openCreateBillModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold transition cursor-pointer"
            >
              <FilePlus className="h-4 w-4" />
              <span>Create Bill</span>
            </button>
          </div>
        </div>

        {detailSuccessMsg && (
          <div className="p-3 rounded-lg bg-green-50 border border-green-300 flex items-center justify-between text-xs text-green-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{detailSuccessMsg}</span>
            </div>
            <button
              onClick={() => setDetailSuccessMsg("")}
              className="cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {docError && (
          <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{docError}</span>
          </div>
        )}

        {loadingCustomerBills ? (
          <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-xs text-gray-500">
            Loading customer bills...
          </div>
        ) : customerBills.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-10 text-center space-y-4">
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-gray-700">
                No bills found for <strong>{viewingCustomer.customer_name}</strong> yet.
              </p>
              <p className="text-xs text-gray-400">
                Create a bill right here to start recording payments, logging visits, and uploading S3 documents.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                onClick={openCreateBillModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold transition cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                <span>Create Bill & Upload Document</span>
              </button>

              <button
                onClick={handleBackToCustomers}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-sentinel-dark text-white text-xs font-semibold hover:bg-gray-800 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Customers</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600">
                Customer Bills ({totalCustomerBills}) — Select a bill to open full details, payments, visits & S3 documents
              </h2>

              <select
                value={customerBillsSortBy}
                onChange={(e) => handleCustomerBillsSortChange(e.target.value)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-sentinel-dark focus:border-sentinel-orange focus:outline-none self-start sm:self-auto cursor-pointer"
              >
                <option value="bill_date">Sort by: Bill Date</option>
                <option value="pending_amount">Sort by: Pending Amount</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase text-gray-500">
                    <th className="py-3 px-4">Bill No.</th>
                    <th className="py-3 px-4">Bill Date</th>
                    <th className="py-3 px-4 text-right">Billed</th>
                    <th className="py-3 px-4 text-right">Received</th>
                    <th className="py-3 px-4 text-right">Pending</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Remarks</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {customerBills.map((bill) => {
                    const billId = getBillId(bill);
                    const pending = getBillPending(bill);

                    return (
                      <tr
                        key={billId}
                        onClick={() => openBillDetails(bill)}
                        className="cursor-pointer hover:bg-orange-100 transition"
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-sentinel-dark whitespace-nowrap">
                          {bill.bill_number}
                        </td>
                        <td className="py-3 px-4 text-gray-600 whitespace-nowrap">
                          {bill.bill_date
                            ? new Date(bill.bill_date).toLocaleDateString("en-IN")
                            : "—"}
                        </td>
                        <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                          {formatCurrency(bill.amount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-green-700 whitespace-nowrap">
                          {formatCurrency(bill.received)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-red-700 whitespace-nowrap">
                          {formatCurrency(pending)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {getStatusBadge(bill)}
                        </td>
                        <td className="py-3 px-4 text-gray-600 max-w-xs truncate">
                          {bill.remarks || bill.remark || "—"}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditBillModal(bill);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark transition cursor-pointer"
                            >
                              <Pencil className="h-3 w-3 text-sentinel-orange" />
                              <span>Edit</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openHistoryModal(
                                    "bill",
                                    billId,
                                    `Bill ${bill.bill_number}`
                                  );
                                }}
                                title="View Bill History"
                                className="inline-flex items-center justify-center p-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-sentinel-dark transition cursor-pointer"
                              >
                                <History className="h-3.5 w-3.5 text-sentinel-orange" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Customer Bills Pagination & Rows Per Page */}
            {totalCustomerBills > 0 && (
              <div className="px-4 py-3 border-t border-gray-200 bg-gray-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-gray-600">
                <div>
                  Showing{" "}
                  <strong className="text-sentinel-dark">
                    {(customerBillsPagination.page - 1) * customerBillsLimit + 1}
                  </strong>
                  –
                  <strong className="text-sentinel-dark">
                    {Math.min(
                      customerBillsPagination.page * customerBillsLimit,
                      totalCustomerBills
                    )}
                  </strong>{" "}
                  of{" "}
                  <strong className="text-sentinel-dark">
                    {totalCustomerBills}
                  </strong>{" "}
                  bills
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="customer-bills-page-limit"
                      className="text-gray-500"
                    >
                      Rows per page:
                    </label>
                    <select
                      id="customer-bills-page-limit"
                      value={customerBillsLimit}
                      onChange={handleCustomerBillsLimitChange}
                      className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-sentinel-dark focus:border-sentinel-orange focus:outline-none cursor-pointer"
                    >
                      {PAGE_LIMIT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleCustomerBillsPageChange(
                          customerBillsPagination.page - 1
                        )
                      }
                      disabled={customerBillsPagination.page <= 1}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-semibold text-sentinel-dark disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span>Previous</span>
                    </button>

                    <span className="px-2 font-medium text-sentinel-dark">
                      Page {customerBillsPagination.page} of{" "}
                      {totalCustomerBillsPages}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        handleCustomerBillsPageChange(
                          customerBillsPagination.page + 1
                        )
                      }
                      disabled={
                        customerBillsPagination.page >= totalCustomerBillsPages
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-semibold text-sentinel-dark disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Customer Unverified Payments Table */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600">
              Unverified Payments ({customerUnverifiedPayments.length})
            </h2>
            <button
              type="button"
              onClick={() => navigate("/unverified-payments")}
              className="text-xs font-semibold text-sentinel-orange hover:underline self-start sm:self-auto cursor-pointer"
            >
              Manage / Migrate →
            </button>
          </div>

          {loadingCustomerUnverified ? (
            <div className="p-6 text-center text-xs text-gray-500">
              Loading unverified payments...
            </div>
          ) : customerUnverifiedPayments.length === 0 ? (
            <div className="p-6 text-center text-xs text-gray-500">
              No unverified payments for this customer.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase text-gray-500">
                    <th className="py-3 px-4">Payment Date</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Mode</th>
                    <th className="py-3 px-4">Bank</th>
                    <th className="py-3 px-4">Reference / UTR ID</th>
                    <th className="py-3 px-4">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {customerUnverifiedPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4 whitespace-nowrap font-medium text-sentinel-dark">
                        {p.payment_date
                          ? new Date(p.payment_date).toLocaleDateString("en-IN")
                          : "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-amber-800 whitespace-nowrap">
                        {formatCurrency(p.amount)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {p.payment_mode ? (
                          <span className="px-2 py-0.5 rounded-full bg-gray-100 text-sentinel-dark text-[11px] font-medium">
                            {p.payment_mode}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-3 px-4 text-gray-600">
                        {p.bank_name || "—"}
                      </td>
                      <td className="py-3 px-4 font-mono text-gray-700 whitespace-nowrap">
                        {p.payment_reference_id || "—"}
                      </td>
                      <td className="py-3 px-4 text-gray-600 max-w-xs truncate">
                        {p.remarks || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/*CREATE BILL (OPTIONAL) MODAL*/}
        {showCreateBillModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-sentinel-dark">
                    Create Bill for {viewingCustomer.customer_name}
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    New bills start as Pending; record payments from the bill details page.
                  </p>
                </div>
                <button
                  onClick={() => setShowCreateBillModal(false)}
                  className="text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {billModalError && (
                <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{billModalError}</span>
                </div>
              )}

              <form onSubmit={handleCreateBillForCustomer} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-sentinel-dark">
                      Bill Number *
                    </label>
                    <div className="mt-1 relative">
                      <FileText className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        value={newBillForm.bill_number}
                        onChange={(e) =>
                          setNewBillForm({
                            ...newBillForm,
                            bill_number: e.target.value,
                          })
                        }
                        placeholder="SB/2026/00126"
                        className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-sentinel-dark">
                      Bill Date *
                    </label>
                    <div className="mt-1 relative">
                      <Calendar className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                      <input
                        type="date"
                        max={todayDate}
                        required
                        value={newBillForm.bill_date}
                        onChange={(e) =>
                          setNewBillForm({
                            ...newBillForm,
                            bill_date: e.target.value,
                          })
                        }
                        className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-sentinel-dark">
                    Total Amount (₹) *
                  </label>
                  <div className="mt-1 relative">
                    <IndianRupee className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={newBillForm.amount}
                      onChange={(e) =>
                        setNewBillForm({ ...newBillForm, amount: e.target.value })
                      }
                      placeholder="50000"
                      className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-sentinel-dark">
                    Remarks / Release Order Note
                  </label>
                  <textarea
                    rows={2}
                    value={newBillForm.remarks}
                    onChange={(e) =>
                      setNewBillForm({ ...newBillForm, remarks: e.target.value })
                    }
                    placeholder="Optional RO number, edition details, or follow-up notes..."
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>

                {/* Optional First Document Upload */}
                <div className="p-3.5 rounded-xl bg-gray-50 border border-dashed border-gray-300 space-y-3">
                  <div className="text-xs font-semibold text-sentinel-dark">
                    Attach First S3 Document (Optional)
                  </div>

                  <div>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setNewBillFile(file);
                        if (file && !newBillDocName) {
                          setNewBillDocName(file.name.replace(/\.[^/.]+$/, ""));
                        }
                      }}
                      className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-sentinel-dark file:text-white hover:file:bg-gray-800 cursor-pointer"
                    />
                  </div>

                  {newBillFile && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-gray-700 mb-1">
                          Document Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={newBillDocName}
                          onChange={(e) => setNewBillDocName(e.target.value)}
                          placeholder="e.g. Release Order"
                          className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-gray-700 mb-1">
                          Document Date *
                        </label>
                        <input
                          type="date"
                          max={todayDate}
                          required
                          value={newBillDocDate}
                          onChange={(e) => setNewBillDocDate(e.target.value)}
                          className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateBillModal(false)}
                    className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingBill}
                    className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {creatingBill
                      ? newBillFile
                        ? "Saving Bill & Uploading..."
                        : "Saving Bill..."
                      : newBillFile
                      ? "Save Bill & Upload"
                      : "Save Bill"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {renderEditBillModal()}
        {renderEditCustomerModal()}
        {renderLedgerModal()}
        {renderHistoryModal()}
      </div>
    );
  }

  //1ST: CUSTOMERS & DEPARTMENTS TABLE
  return (
    <div className="space-y-6">
      {/* Header & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-sentinel-dark">
            Customers & Departments
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Total Registered Clients: {pagination.total}
          </p>
        </div>

        <button
          onClick={() => {
            setError("");
            setShowModal(true);
            loadStates();
            loadDistricts(formData.address.state || "Assam");
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-sm font-semibold transition cursor-pointer"
        >
          <UserPlus className="h-4 w-4" />
          <span>Add Customer</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-3 rounded-lg bg-green-50 border border-green-300 flex items-center justify-between text-xs text-green-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg("")} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search & Location Filter Bar */}
      <form
        onSubmit={handleSearch}
        className="flex flex-wrap items-center gap-2"
      >
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-4 w-4 text-gray-400 absolute left-3 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, contact, phone, email, or GST..."
            className="pl-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
          />
        </div>

        <select
          value={filterState}
          onChange={(e) => {
            const nextState = e.target.value;
            setFilterState(nextState);
            setFilterDistrict("");
            if (nextState) loadDistricts(nextState);
          }}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-sentinel-dark focus:border-sentinel-orange focus:outline-none"
        >
          <option value="">
            {loadingStates ? "Loading states..." : "All States"}
          </option>
          {statesList.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        
         <select
          value={filterDistrict}
          onChange={(e) => setFilterDistrict(e.target.value)}
          disabled={!filterState || loadingDistrictsState === filterState}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-sentinel-dark focus:border-sentinel-orange focus:outline-none disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
        >
          <option value="">
            {!filterState
              ? "Select State first"
              : loadingDistrictsState === filterState
              ? "Loading districts..."
              : "All Districts"}
          </option>
          {(districtsCache[filterState] || []).map((dist) => (
            <option key={dist} value={dist}>
              {dist}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={filterTown}
          onChange={(e) => setFilterTown(e.target.value)}
          placeholder="Town"
          className="w-40 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
        />

        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-sentinel-dark text-white text-sm font-medium hover:bg-gray-800 cursor-pointer"
        >
          Search
        </button>

        {(searchQuery || filterState || filterDistrict || filterTown) && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setFilterState("");
              setFilterDistrict("");
              setFilterTown("");
              fetchCustomers("", 1, pageLimit, {
                state: "",
                district: "",
                town: "",
              });
            }}
            className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm text-gray-600 hover:bg-gray-50 cursor-pointer"
          >
            Reset
          </button>
        )}
      </form>

      {/* Customer Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">
            Loading customers...
          </div>
        ) : customers.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            No customers found. Click <strong>Add Customer</strong> to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase text-gray-500">
                  <th className="py-3 px-4">S.No</th>
                  <th className="py-3 px-4">Customer / Department</th>
                  <th className="py-3 px-4">Contact Person</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Address</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Total Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {customers.map((cust, index) => (
                  <tr
                    key={cust.id}
                    onClick={() => handleViewCustomer(cust)}
                    className="cursor-pointer hover:bg-orange-100 transition"
                  >
                    <td className="py-3 px-4 font-mono text-gray-500">
                      {(pagination.page - 1) * pageLimit + index + 1}
                    </td>
                    <td className="py-3 px-4 font-semibold text-sentinel-dark">
                      {cust.customer_name}
                    </td>
                    <td className="py-3 px-4">{cust.contact_person_name}</td>
                    <td className="py-3 px-4 font-mono">
                      {cust.phone_number || "—"}
                    </td>
                    <td className="py-3 px-4 text-gray-600">
                      {cust.email || "—"}
                    </td>
                    <td className="py-3 px-4 text-gray-600">
                      {formatShortAddress(cust.address) || "—"}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono whitespace-nowrap ${
                        Number(cust.total_pending_amount || 0) > 0
                          ? "font-semibold text-red-700"
                          : "text-gray-500"
                      }`}
                    >
                      {formatCurrency(cust.total_pending_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination & Rows Per Page Bar */}
        {!loading && pagination.total > 0 && (
          <div className="px-4 py-3 border-t border-gray-200 bg-gray-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-gray-600">
            <div>
              Showing{" "}
              <strong className="text-sentinel-dark">
                {(pagination.page - 1) * pageLimit + 1}
              </strong>
              –
              <strong className="text-sentinel-dark">
                {Math.min(pagination.page * pageLimit, pagination.total)}
              </strong>{" "}
              of <strong className="text-sentinel-dark">{pagination.total}</strong>{" "}
              customers
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <label htmlFor="customers-page-limit" className="text-gray-500">
                  Rows per page:
                </label>
                <select
                  id="customers-page-limit"
                  value={pageLimit}
                  onChange={handleLimitChange}
                  className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-sentinel-dark focus:border-sentinel-orange focus:outline-none cursor-pointer"
                >
                  {PAGE_LIMIT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page <= 1}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-semibold text-sentinel-dark disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </button>

                <span className="px-2 font-medium text-sentinel-dark">
                  Page {pagination.page} of {pagination.totalPages}
                </span>

                <button
                  type="button"
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page >= pagination.totalPages}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-semibold text-sentinel-dark disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/*Customer Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-sentinel-dark">
                Add New Customer
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleCreateCustomer} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  Customer / Organization Name *
                </label>
                <div className="mt-1 relative">
                  <Building2 className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={formData.customer_name}
                    onChange={(e) =>
                      setFormData({ ...formData, customer_name: e.target.value })
                    }
                    placeholder="e.g. ABC pvt"
                    className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  Contact Person Name *
                </label>
                <div className="mt-1 relative">
                  <User className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={formData.contact_person_name}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contact_person_name: e.target.value,
                      })
                    }
                    placeholder="e.g. First Last"
                    className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  Email Address (Optional)
                </label>
                <div className="mt-1 relative">
                  <Mail className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData({ ...formData, email: e.target.value })
                    }
                    placeholder="account@gmail.com"
                    className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  Phone Number (Optional)
                </label>
                <div className="mt-1 relative">
                  <Phone className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={formData.phone_number}
                    onChange={(e) => {
                      const digitsOnly = e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 10);
                      setFormData({ ...formData, phone_number: digitsOnly });
                    }}
                    placeholder="9876543210"
                    className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  GST Number (Optional)
                </label>
                <div className="mt-1 relative">
                  <Hash className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    maxLength={15}
                    value={formData.gst_number}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        gst_number: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="e.g. 18ABCDE1234F1Z5"
                    className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono uppercase focus:border-sentinel-orange focus:outline-none"
                  />
                </div>
              </div>

              {renderAddressFields(formData.address, (nextAddr) =>
                setFormData({ ...formData, address: nextAddr })
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Saving..." : "Save Customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {renderEditCustomerModal()}
      {renderHistoryModal()}
    </div>
  );
}
import React, { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Search,
  FilePlus,
  FileText,
  Upload,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  X,
  Calendar,
  IndianRupee,
  Building2,
  Paperclip,
  Loader2,
  Pencil,
  CreditCard,
  Hash,
  Landmark,
  Plus,
  MapPin,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  MessageSquare,
  User,
  Phone,
  Trash2,
  History,
} from "lucide-react";
import {
  billAPI,
  customerAPI,
  documentAPI,
  paymentAPI,
  visitAPI,
  visitDocumentAPI,
  adminRecordAPI,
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

const getTodayLocalDate = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function Bills() {
  const navigate = useNavigate();
  const location = useLocation();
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

  // Bills list & filters
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState("bill_date");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [pageLimit, setPageLimit] = useState(10);

  // Selected Bill Details Page state
  const [selectedBill, setSelectedBill] = useState(null);
  const [activeBillTab, setActiveBillTab] = useState("payments");
  const [detailSuccessMsg, setDetailSuccessMsg] = useState("");

  // Searchable Customer Dropdown state (Create Bill modal)
  const [customers, setCustomers] = useState([]);
  const [customerSearchTerm, setCustomerSearchTerm] = useState("");
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [loadingCustomerOptions, setLoadingCustomerOptions] = useState(false);
  const customerDropdownRef = useRef(null);
  const customerSearchReqRef = useRef(0);

  // Global notifications
  const [successMsg, setSuccessMsg] = useState("");
  const [pageError, setPageError] = useState("");

  // Create Bill Modal state (no received field)
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [billForm, setBillForm] = useState({
    customer_id: "",
    bill_number: "",
    bill_date: todayDate,
    amount: "",
    remarks: "",
  });
  const [creatingBill, setCreatingBill] = useState(false);
  const [modalError, setModalError] = useState("");

  // Edit Bill Modal state (no received field)
  const [editingBill, setEditingBill] = useState(null);
  const [editBillForm, setEditBillForm] = useState({
    bill_number: "",
    bill_date: "",
    amount: "",
    remarks: "",
  });
  const [updatingBill, setUpdatingBill] = useState(false);
  const [editBillError, setEditBillError] = useState("");

  // Payments Tab & Modal state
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

  // Visits Tab & Modal state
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

  // Visit Documents (AWS S3) Modal state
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

  // Edit Visit Document Modal state
  const [editingVisitDoc, setEditingVisitDoc] = useState(null);
  const [editVisitDocForm, setEditVisitDocForm] = useState({
    document_name: "",
    document_date: "",
  });
  const [editVisitDocFile, setEditVisitDocFile] = useState(null);
  const [updatingVisitDoc, setUpdatingVisitDoc] = useState(false);
  const [editVisitDocError, setEditVisitDocError] = useState("");

  // Search Payment by Reference / UTR ID Modal state
  const [showRefModal, setShowRefModal] = useState(false);
  const [refQuery, setRefQuery] = useState("");
  const [refResults, setRefResults] = useState([]);
  const [refSearched, setRefSearched] = useState(false);
  const [searchingRef, setSearchingRef] = useState(false);
  const [refError, setRefError] = useState("");

  // S3 Document Tab state
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [docName, setDocName] = useState("");
  const [docDate, setDocDate] = useState(todayDate);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docError, setDocError] = useState("");
  const [docSuccess, setDocSuccess] = useState("");
  const [openingDocId, setOpeningDocId] = useState(null);

  // Edit S3 Document Modal state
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

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      statusFilter ||
      sortBy !== "bill_date" ||
      dateFrom ||
      dateTo ||
      minAmount !== "" ||
      maxAmount !== ""
  );

  const scrollToTop = () => {
    const mainEl = document.querySelector("main");
    if (mainEl) mainEl.scrollTo({ top: 0, behavior: "instant" });
    window.scrollTo({ top: 0, behavior: "instant" });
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

  const formatCustomerLabel = (customer) => {
    if (!customer) return "";
    const contactName = (customer.contact_person_name || "").trim();
    return contactName
      ? `${customer.customer_name} (${contactName})`
      : customer.customer_name;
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

  const fetchBills = async (
    q = searchQuery,
    status = statusFilter,
    page = 1,
    limit = pageLimit,
    rangeFilters = {
      date_from: dateFrom,
      date_to: dateTo,
      min_amount: minAmount,
      max_amount: maxAmount,
    },
    sort = sortBy
  ) => {
    setLoading(true);
    try {
      const params = { page, limit };
      if (q.trim()) params.q = q.trim();
      if (status) params.status = status;
      if (sort) params.sort_by = sort;
      if (rangeFilters.date_from) params.date_from = rangeFilters.date_from;
      if (rangeFilters.date_to) params.date_to = rangeFilters.date_to;
      if (rangeFilters.min_amount !== "" && rangeFilters.min_amount !== null) {
        params.min_amount = Number(rangeFilters.min_amount);
      }
      if (rangeFilters.max_amount !== "" && rangeFilters.max_amount !== null) {
        params.max_amount = Number(rangeFilters.max_amount);
      }

      const res = await billAPI.search(params);
      const list = res.data.bills || res.data.data || [];
      setBills(list);

      const apiPag = res.data.pagination || {};
      const total = Number(apiPag.total ?? list.length);
      const currentPage = Number(apiPag.page ?? apiPag.currentPage ?? page);
      const totalPages = Number(
        apiPag.totalPages ??
          apiPag.total_pages ??
          Math.max(1, Math.ceil(total / limit))
      );
      setPagination({ total, page: currentPage, totalPages });
      setPageError("");
    } catch (err) {
      const anyFilterSet = Boolean(
        q.trim() ||
          status ||
          rangeFilters.date_from ||
          rangeFilters.date_to ||
          rangeFilters.min_amount !== "" ||
          rangeFilters.max_amount !== ""
      );
      if (anyFilterSet) {
        setPageError(
          err.response?.data?.message || "Failed to load bills. Please try again."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchCustomerOptions = async (q = "") => {
    const requestId = ++customerSearchReqRef.current;
    setLoadingCustomerOptions(true);
    try {
      const params = { page: 1, limit: 20 };
      if (q.trim()) params.q = q.trim();
      const res = await customerAPI.search(params);
      if (requestId === customerSearchReqRef.current) {
        setCustomers(res.data.customers || []);
      }
    } catch (err) {
      console.error("Failed to load customers for dropdown:", err);
    } finally {
      if (requestId === customerSearchReqRef.current) {
        setLoadingCustomerOptions(false);
      }
    }
  };

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;
    fetchBills("", "", 1, 10, {
      date_from: "",
      date_to: "",
      min_amount: "",
      max_amount: "",
    });
  }, []);

  useEffect(() => {
    const billToOpen = location.state?.openBill;
    if (!billToOpen) return;
    openBillDetails(billToOpen);
    window.history.replaceState({}, "");
  }, [location.state]);

  // Debounced live backend search for the Customer dropdown in Create Bill modal
  useEffect(() => {
    if (!showCreateModal || billForm.customer_id) return;

    const delay = customerSearchTerm.trim() ? 250 : 0;
    const timer = setTimeout(() => {
      fetchCustomerOptions(customerSearchTerm);
    }, delay);

    return () => clearTimeout(timer);
  }, [showCreateModal, customerSearchTerm, billForm.customer_id]);

  // Close customer dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        customerDropdownRef.current &&
        !customerDropdownRef.current.contains(e.target)
      ) {
        setCustomerDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // ==================== BILL DETAILS PAGE LOADERS ====================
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
        setBills((prev) =>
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

  const loadDocumentsForBill = async (billId) => {
    setDocuments([]);
    setDocError("");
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
  };

  const openBillDetails = async (bill, initialTab = "payments") => {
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

    await Promise.all([
      loadPaymentsForBill(billId),
      loadVisitsForBill(billId),
      loadDocumentsForBill(billId),
    ]);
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

  const handleGoToCustomerBills = () => {
    if (!selectedBill?.customer_id) return;
    navigate("/customers", {
      state: {
        openCustomerId: selectedBill.customer_id,
        openCustomerName: selectedBill.customer_name || "",
      },
    });
  };

  // ==================== CREATE BILL HANDLERS ====================
  const openCreateBillModal = () => {
    setModalError("");
    setBillForm({
      customer_id: "",
      bill_number: "",
      bill_date: todayDate,
      amount: "",
      remarks: "",
    });
    setCustomerSearchTerm("");
    setCustomerDropdownOpen(false);
    setShowCreateModal(true);
  };

  const closeCreateBillModal = () => {
    setShowCreateModal(false);
    setCustomerDropdownOpen(false);
    setCustomerSearchTerm("");
    setModalError("");
  };

  const handleSelectCustomer = (customer) => {
    setBillForm((prev) => ({ ...prev, customer_id: String(customer.id) }));
    setCustomerSearchTerm(formatCustomerLabel(customer));
    setCustomerDropdownOpen(false);
    setModalError("");
  };

  const handleClearSelectedCustomer = () => {
    setBillForm((prev) => ({ ...prev, customer_id: "" }));
    setCustomerSearchTerm("");
    setCustomerDropdownOpen(true);
  };

  const validateRangeFilters = () => {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      setPageError("From Date cannot be later than To Date.");
      return false;
    }

    if (minAmount !== "" && Number(minAmount) < 0) {
      setPageError("Minimum amount must be 0 or greater.");
      return false;
    }

    if (maxAmount !== "" && Number(maxAmount) < 0) {
      setPageError("Maximum amount must be 0 or greater.");
      return false;
    }

    if (
      minAmount !== "" &&
      maxAmount !== "" &&
      Number(minAmount) > Number(maxAmount)
    ) {
      setPageError("Minimum amount cannot be greater than Maximum amount.");
      return false;
    }

    setPageError("");
    return true;
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!validateRangeFilters()) return;
    fetchBills(searchQuery, statusFilter, 1, pageLimit);
  };

  const handleStatusChange = (newStatus) => {
    setStatusFilter(newStatus);
    if (!validateRangeFilters()) return;
    fetchBills(searchQuery, newStatus, 1, pageLimit);
  };

  const handleSortChange = (newSort) => {
    setSortBy(newSort);
    if (!validateRangeFilters()) return;
    fetchBills(
      searchQuery,
      statusFilter,
      1,
      pageLimit,
      {
        date_from: dateFrom,
        date_to: dateTo,
        min_amount: minAmount,
        max_amount: maxAmount,
      },
      newSort
    );
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusFilter("");
    setSortBy("bill_date");
    setDateFrom("");
    setDateTo("");
    setMinAmount("");
    setMaxAmount("");
    setPageError("");
    fetchBills(
      "",
      "",
      1,
      pageLimit,
      {
        date_from: "",
        date_to: "",
        min_amount: "",
        max_amount: "",
      },
      "bill_date"
    );
  };

  const handleLimitChange = (e) => {
    const newLimit = Number(e.target.value);
    setPageLimit(newLimit);
    if (!validateRangeFilters()) return;
    fetchBills(searchQuery, statusFilter, 1, newLimit);
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > pagination.totalPages || loading) return;
    fetchBills(searchQuery, statusFilter, newPage, pageLimit);
  };

  const handleCreateBill = async (e) => {
    e.preventDefault();
    setModalError("");
    setSuccessMsg("");

    if (!billForm.customer_id) {
      setModalError("Please search and select a registered customer from the list.");
      setCustomerDropdownOpen(true);
      return;
    }

    const parsedAmount = parseFloat(billForm.amount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setModalError("Please enter a valid total bill amount greater than 0.");
      return;
    }

    setCreatingBill(true);

    try {
      const payload = {
        customer_id: Number(billForm.customer_id),
        bill_number: billForm.bill_number.trim(),
        bill_date: billForm.bill_date,
        amount: parsedAmount,
        remarks: billForm.remarks.trim(),
      };

      const res = await billAPI.create(payload);
      setSuccessMsg(res.data.message || "Bill created successfully!");
      setBillForm({
        customer_id: "",
        bill_number: "",
        bill_date: todayDate,
        amount: "",
        remarks: "",
      });
      setCustomerSearchTerm("");
      setCustomerDropdownOpen(false);
      setShowCreateModal(false);
      fetchBills(searchQuery, statusFilter, 1, pageLimit);
    } catch (err) {
      setModalError(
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
      };

      setBills((prev) =>
        prev.map((b) => (getBillId(b) === billId ? mergedBill : b))
      );

      if (selectedBill && getBillId(selectedBill) === billId) {
        setSelectedBill(mergedBill);
        setDetailSuccessMsg(res.data?.message || "Bill updated successfully!");
      } else {
        setSuccessMsg(res.data?.message || "Bill updated successfully!");
      }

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

  // ==================== PAYMENT ADD / EDIT HANDLERS ====================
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
        setBills((prev) =>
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

  // ==================== BILL VISIT ADD / EDIT HANDLERS ====================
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

  // ==================== VISIT DOCUMENTS (S3) HANDLERS ====================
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
      const input = document.getElementById("bills-visit-s3-doc-input");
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

  // ==================== REFERENCE ID SEARCH HANDLERS ====================
  const openRefSearchModal = () => {
    setRefQuery("");
    setRefResults([]);
    setRefSearched(false);
    setRefError("");
    setShowRefModal(true);
  };

  const handleSearchByReference = async (e) => {
    e.preventDefault();
    const trimmed = refQuery.trim();
    if (!trimmed) {
      setRefError("Please enter a payment reference / UTR ID.");
      return;
    }

    setRefError("");
    setRefResults([]);
    setRefSearched(false);
    setSearchingRef(true);

    try {
      const res = await paymentAPI.searchByReference(trimmed);
      setRefResults(res.data.payments || res.data.data || []);
      setRefSearched(true);
    } catch (err) {
      if (err.response?.status === 404) {
        setRefResults([]);
        setRefSearched(true);
      } else {
        setRefError(
          err.response?.data?.message ||
            "Failed to search payments by reference ID."
        );
      }
    } finally {
      setSearchingRef(false);
    }
  };

  // ==================== S3 DOCUMENTS HANDLERS ====================
  const handleUploadDocument = async (e) => {
    e.preventDefault();
    if (!selectedFile || !selectedBill || !docName.trim() || !docDate) return;

    const billId = getBillId(selectedBill);
    setDocError("");
    setDocSuccess("");
    setUploadingDoc(true);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("document_name", docName.trim());
      formData.append("document_date", docDate);

      const res = await documentAPI.upload(billId, formData);
      setDocSuccess(res.data.message || "Document uploaded to AWS S3!");
      setSelectedFile(null);
      setDocName("");

      const fileInput = document.getElementById("bills-s3-doc-input");
      if (fileInput) fileInput.value = "";

      const listRes = await documentAPI.listByBill(billId);
      setDocuments(listRes.data.documents || listRes.data.data || []);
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
      setDocuments(listRes.data.documents || listRes.data.data || []);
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

      if (entityType === "bill") {
        handleBackToBills();
        setSuccessMsg(msg);
        await fetchBills(searchQuery, statusFilter, pagination.page, pageLimit);
      } else if (entityType === "payment" && selectedBill) {
        setPaymentSuccess(msg);
        await loadPaymentsForBill(getBillId(selectedBill));
      } else if (entityType === "visit" && selectedBill) {
        setVisitSuccess(msg);
        await loadVisitsForBill(getBillId(selectedBill));
      } else if (entityType === "document" && selectedBill) {
        setDocSuccess(msg);
        await loadDocumentsForBill(getBillId(selectedBill));
      }
    } catch (err) {
      const errMsg =
        err.response?.data?.message || `Unable to delete ${entityType}.`;
      if (entityType === "payment") setPaymentError(errMsg);
      else if (entityType === "visit") setVisitError(errMsg);
      else if (entityType === "document") setDocError(errMsg);
      else setPageError(errMsg);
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

  // ==================== SHARED EDIT BILL MODAL ====================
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

  // ==================== VISIT DOCUMENTS MODAL ====================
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
                    id="bills-visit-s3-doc-input"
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

  // ==================== EDIT VISIT DOCUMENT SUB-MODAL ====================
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

  // ==================== 2ND PAGE: DEDICATED BILL DETAILS WITH TABS (PAYMENTS | VISITS | DOCUMENTS) ====================
  if (selectedBill) {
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
            onClick={handleBackToBills}
            className="hover:text-sentinel-orange transition cursor-pointer"
          >
            Bills & Documents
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
                {selectedBill.customer_name || `Customer #${selectedBill.customer_id}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {selectedBill.customer_id && (
              <button
                type="button"
                onClick={handleGoToCustomerBills}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sentinel-orange/40 bg-orange-50 hover:bg-orange-100 text-xs font-semibold text-sentinel-dark transition cursor-pointer"
              >
                <Building2 className="h-3.5 w-3.5 text-sentinel-orange" />
                <span>Customer Bills</span>
              </button>
            )}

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

        {/* Main Bill Summary Card (Pinned Above Tabs) */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-5">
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

        {/* ==================== TABBED WORKSPACE (PAYMENTS | VISITS | DOCUMENTS) ==================== */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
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
                        id="bills-s3-doc-input"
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

        <RecordHistoryModal
          isOpen={historyModal.isOpen}
          onClose={closeHistoryModal}
          entityType={historyModal.entityType}
          entityId={historyModal.entityId}
          title={historyModal.title}
        />
      </div>
    );
  }

  // ==================== 1ST PAGE: BILLS TABLE ====================
  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-sentinel-dark">
            Bills, Payments & S3 Document Vault
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Select any bill row to open full details, payments, visits & S3 documents •
            Total Bills: {pagination.total}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openRefSearchModal}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-sentinel-dark text-xs font-semibold transition cursor-pointer"
          >
            <Hash className="h-4 w-4 text-sentinel-orange" />
            <span>Find by UTR / Ref ID</span>
          </button>

          <button
            type="button"
            onClick={openCreateBillModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-sm font-semibold transition cursor-pointer"
          >
            <FilePlus className="h-4 w-4" />
            <span>Create Bill</span>
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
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

      {pageError && (
        <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      {/* Search & Filter Bar (Query, Status, Date Range, Amount Range) */}
      <form
        onSubmit={handleSearchSubmit}
        className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm space-y-3"
      >
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-gray-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by bill number, customer name, phone, or email..."
              className="pl-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-sentinel-dark focus:border-sentinel-orange focus:outline-none"
          >
            <option value="">All Payment Statuses</option>
            <option value="pending">Pending</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => handleSortChange(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-sentinel-dark focus:border-sentinel-orange focus:outline-none"
          >
            <option value="bill_date">Sort by: Bill Date</option>
            <option value="pending_amount">Sort by: Pending Amount</option>
          </select>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-sentinel-dark text-white text-sm font-medium hover:bg-gray-800 cursor-pointer"
            >
              Apply
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm text-gray-600 hover:bg-gray-50 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Date Range & Amount Range */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-gray-100">
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              From Date
            </label>
            <div className="relative">
              <Calendar className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2.5 pointer-events-none" />
              <input
                type="date"
                max={dateTo || todayDate}
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="pl-8 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-sentinel-dark focus:border-sentinel-orange focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              To Date
            </label>
            <div className="relative">
              <Calendar className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2.5 pointer-events-none" />
              <input
                type="date"
                min={dateFrom || undefined}
                max={todayDate}
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="pl-8 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-sentinel-dark focus:border-sentinel-orange focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              Min Amount (₹)
            </label>
            <div className="relative">
              <IndianRupee className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2.5 pointer-events-none" />
              <input
                type="number"
                min="0"
                step="0.01"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                placeholder="0"
                className="pl-8 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-sentinel-dark focus:border-sentinel-orange focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              Max Amount (₹)
            </label>
            <div className="relative">
              <IndianRupee className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2.5 pointer-events-none" />
              <input
                type="number"
                min="0"
                step="0.01"
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
                placeholder="Any"
                className="pl-8 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-sentinel-dark focus:border-sentinel-orange focus:outline-none"
              />
            </div>
          </div>
        </div>
      </form>

      {/* Bills Table (Full Row Clickable) */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">
            Loading bills...
          </div>
        ) : bills.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            No bills found.{" "}
            {hasActiveFilters ? (
              <span>Try adjusting or resetting your filters.</span>
            ) : (
              <span>
                Click <strong>Create Bill</strong> to record an invoice.
              </span>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase text-gray-500">
                  <th className="py-3 px-4">Bill No.</th>
                  <th className="py-3 px-4">Customer / Dept</th>
                  <th className="py-3 px-4">Bill Date</th>
                  <th className="py-3 px-4 text-right">Billed Amount</th>
                  <th className="py-3 px-4 text-right">Received</th>
                  <th className="py-3 px-4 text-right">Pending Due</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 font-semibold">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {bills.map((bill) => {
                  const rowId = getBillId(bill);
                  const pending = getBillPending(bill);
                  return (
                    <tr
                      key={rowId}
                      onClick={() => openBillDetails(bill)}
                      className="cursor-pointer hover:bg-orange-100 transition"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-sentinel-dark whitespace-nowrap">
                        {bill.bill_number}
                      </td>
                      <td className="py-3 px-4 font-medium text-sentinel-dark">
                        {bill.customer_name || `Customer #${bill.customer_id}`}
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
                      <td
                        className="py-3 px-4 text-gray-600 max-w-xs truncate"
                        title={bill.remark || bill.remarks || ""}
                      >
                        {bill.remark || bill.remarks || "—"}
                      </td>
                    </tr>
                  );
                })}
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
              bills
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <label htmlFor="bills-page-limit" className="text-gray-500">
                  Rows per page:
                </label>
                <select
                  id="bills-page-limit"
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

      {/* CREATE BILL MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-md w-full p-6">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-sentinel-dark">
                  Create New Advertising Bill
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  New bills start as Pending; click a bill row to record payments.
                </p>
              </div>
              <button
                type="button"
                onClick={closeCreateBillModal}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalError && (
              <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleCreateBill} className="space-y-4">
              <div ref={customerDropdownRef} className="relative">
                <label className="block text-xs font-medium text-sentinel-dark">
                  Customer / Department *
                </label>
                <div className="mt-1 relative">
                  <Building2 className="h-4 w-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={customerSearchTerm}
                    onFocus={() => setCustomerDropdownOpen(true)}
                    onChange={(e) => {
                      setCustomerSearchTerm(e.target.value);
                      if (billForm.customer_id) {
                        setBillForm((prev) => ({ ...prev, customer_id: "" }));
                      }
                      setCustomerDropdownOpen(true);
                    }}
                    placeholder="Search customer or contact person..."
                    autoComplete="off"
                    className="pl-9 pr-14 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />

                  <div className="absolute right-2.5 top-2.5 flex items-center gap-1">
                    {loadingCustomerOptions && (
                      <Loader2 className="h-4 w-4 text-sentinel-orange animate-spin" />
                    )}
                    {customerSearchTerm && (
                      <button
                        type="button"
                        onClick={handleClearSelectedCustomer}
                        title="Clear selection"
                        className="text-gray-400 hover:text-gray-600 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCustomerDropdownOpen((prev) => !prev)}
                      className="text-gray-400 hover:text-gray-600 cursor-pointer"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          customerDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {customerDropdownOpen && (
                  <div className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-y-auto">
                    {loadingCustomerOptions && customers.length === 0 ? (
                      <div className="px-3 py-4 text-xs text-gray-500 flex items-center justify-center gap-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-sentinel-orange" />
                        <span>Searching customers...</span>
                      </div>
                    ) : customers.length === 0 ? (
                      <div className="px-3 py-4 text-xs text-gray-500 text-center">
                        No matching customer found.
                      </div>
                    ) : (
                      <ul className="divide-y divide-gray-100">
                        {customers.map((c) => {
                          const isSelected = String(c.id) === String(billForm.customer_id);
                          return (
                            <li key={c.id}>
                              <button
                                type="button"
                                onClick={() => handleSelectCustomer(c)}
                                className={`w-full text-left px-3 py-2 transition cursor-pointer ${
                                  isSelected
                                    ? "bg-orange-100 text-sentinel-dark"
                                    : "hover:bg-orange-100/80 text-sentinel-dark"
                                }`}
                              >
                                <div className="text-xs font-semibold truncate">
                                  {formatCustomerLabel(c)}
                                </div>
                                {c.phone_number && (
                                  <div className="text-[11px] text-gray-500 font-mono mt-0.5">
                                    {c.phone_number}
                                  </div>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>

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
                      value={billForm.bill_number}
                      onChange={(e) =>
                        setBillForm({ ...billForm, bill_number: e.target.value })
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
                      value={billForm.bill_date}
                      onChange={(e) =>
                        setBillForm({ ...billForm, bill_date: e.target.value })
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
                    value={billForm.amount}
                    onChange={(e) =>
                      setBillForm({ ...billForm, amount: e.target.value })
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
                  value={billForm.remarks}
                  onChange={(e) =>
                    setBillForm({ ...billForm, remarks: e.target.value })
                  }
                  placeholder="Optional RO number, edition details, or follow-up notes..."
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeCreateBillModal}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingBill}
                  className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {creatingBill ? "Saving Bill..." : "Save Bill"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FIND PAYMENT BY REFERENCE / UTR ID MODAL */}
      {showRefModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-2xl w-full p-6 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4 shrink-0">
              <div>
                <h3 className="text-base font-bold text-sentinel-dark">
                  Find Payment by Reference / UTR ID
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Look up NEFT, RTGS, IMPS, UPI, or cheque reference numbers across all bills.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRefModal(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSearchByReference} className="flex gap-2 mb-4 shrink-0">
              <div className="relative flex-1">
                <Hash className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={refQuery}
                  onChange={(e) => setRefQuery(e.target.value)}
                  placeholder="Enter Reference / UTR ID (e.g. NEFT202612190001)"
                  className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={searchingRef}
                className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {searchingRef ? "Searching..." : "Search"}
              </button>
            </form>

            {refError && (
              <div className="mb-3 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{refError}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto">
              {searchingRef ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Searching payments...</span>
                </div>
              ) : refSearched && refResults.length === 0 ? (
                <div className="py-10 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-lg bg-gray-50">
                  No payment found for reference ID{" "}
                  <strong className="font-mono text-sentinel-dark">{refQuery}</strong>.
                </div>
              ) : refResults.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                    Matching Payments ({refResults.length})
                  </div>
                  {refResults.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-lg border border-gray-200 bg-gray-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-sentinel-dark">
                            {p.bill_number || `Bill #${p.bill_id}`}
                          </span>
                          <span className="text-xs font-bold font-mono text-green-700">
                            {formatCurrency(p.amount)}
                          </span>
                          {p.payment_mode && (
                            <span className="px-2 py-0.5 rounded-full bg-white border border-gray-200 text-[10px] font-semibold text-sentinel-dark">
                              {p.payment_mode}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-gray-600 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span>
                            Date:{" "}
                            {p.payment_date
                              ? new Date(p.payment_date).toLocaleDateString("en-IN")
                              : "—"}
                          </span>
                          {p.bank_name && (
                            <span className="inline-flex items-center gap-1">
                              <Landmark className="h-3 w-3 text-gray-400" />
                              {p.bank_name}
                            </span>
                          )}
                          <span className="font-mono">
                            Ref: {p.payment_reference_id}
                          </span>
                        </div>
                        {p.remarks && (
                          <p className="text-[11px] text-gray-500">{p.remarks}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-gray-400">
                  Enter a transaction reference or UTR ID above to view linked bills.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
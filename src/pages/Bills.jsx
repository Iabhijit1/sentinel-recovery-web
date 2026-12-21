import React, { useState, useEffect, useRef } from "react";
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
} from "lucide-react";
import {
  billAPI,
  customerAPI,
  documentAPI,
  paymentAPI,
  visitAPI,
} from "../services/api";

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

export default function Bills() {
  // Bills list & filters
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });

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
    bill_date: new Date().toISOString().split("T")[0],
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

  // Payments Split Modal state
  const [paymentBill, setPaymentBill] = useState(null);
  const [billPayments, setBillPayments] = useState([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    payment_date: new Date().toISOString().split("T")[0],
    amount: "",
    payment_mode: "NEFT",
    bank_name: "",
    payment_reference_id: "",
    remarks: "",
  });
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentSuccess, setPaymentSuccess] = useState("");

  // Visits Split Modal state
  const [visitBill, setVisitBill] = useState(null);
  const [billVisits, setBillVisits] = useState([]);
  const [loadingVisits, setLoadingVisits] = useState(false);
  const [editingVisit, setEditingVisit] = useState(null);
  const [visitForm, setVisitForm] = useState({
    visitor_person_name: "",
    visit_date: new Date().toISOString().split("T")[0],
    remarks: "",
  });
  const [savingVisit, setSavingVisit] = useState(false);
  const [visitError, setVisitError] = useState("");
  const [visitSuccess, setVisitSuccess] = useState("");

  // Search Payment by Reference / UTR ID Modal state
  const [showRefModal, setShowRefModal] = useState(false);
  const [refQuery, setRefQuery] = useState("");
  const [refResults, setRefResults] = useState([]);
  const [refSearched, setRefSearched] = useState(false);
  const [searchingRef, setSearchingRef] = useState(false);
  const [refError, setRefError] = useState("");

  // S3 Document Panel state
  const [selectedBill, setSelectedBill] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [docName, setDocName] = useState("");
  const [docDate, setDocDate] = useState(new Date().toISOString().split("T")[0]);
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

  const fetchBills = async (q = searchQuery, status = statusFilter) => {
    setLoading(true);
    try {
      const params = {};
      if (q.trim()) params.q = q.trim();
      if (status) params.status = status;

      const res = await billAPI.search(params);
      const list = res.data.bills || res.data.data || [];
      setBills(list);
      setPagination(
        res.data.pagination || { total: list.length, page: 1, totalPages: 1 }
      );
      setPageError("");
    } catch (err) {
      if (q.trim() || status) {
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
    fetchBills("", "");
  }, []);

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

  const openCreateBillModal = () => {
    setModalError("");
    setBillForm({
      customer_id: "",
      bill_number: "",
      bill_date: new Date().toISOString().split("T")[0],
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

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchBills(searchQuery, statusFilter);
  };

  const handleStatusChange = (newStatus) => {
    setStatusFilter(newStatus);
    fetchBills(searchQuery, newStatus);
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
        bill_date: new Date().toISOString().split("T")[0],
        amount: "",
        remarks: "",
      });
      setCustomerSearchTerm("");
      setCustomerDropdownOpen(false);
      setShowCreateModal(false);
      fetchBills(searchQuery, statusFilter);
    } catch (err) {
      setModalError(
        err.response?.data?.message ||
          "Unable to create bill. Please check all required fields."
      );
    } finally {
      setCreatingBill(false);
    }
  };

  // ==================== EDIT BILL HANDLERS (NO RECEIVED FIELD) ====================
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
      setSuccessMsg(res.data?.message || "Bill updated successfully!");
      setEditingBill(null);
      await fetchBills(searchQuery, statusFilter);

      if (selectedBill && getBillId(selectedBill) === billId) {
        setSelectedBill((prev) => ({
          ...prev,
          ...payload,
          ...(res.data?.bill || {}),
        }));
      }
    } catch (err) {
      setEditBillError(
        err.response?.data?.message ||
          "Unable to update bill. Check for duplicate bill number or invalid values."
      );
    } finally {
      setUpdatingBill(false);
    }
  };

  // ==================== PAYMENTS SPLIT MODAL HANDLERS ====================
  const resetPaymentForm = () => {
    setEditingPayment(null);
    setPaymentForm({
      payment_date: new Date().toISOString().split("T")[0],
      amount: "",
      payment_mode: "NEFT",
      bank_name: "",
      payment_reference_id: "",
      remarks: "",
    });
  };

  const fetchBillPayments = async (billId) => {
    setLoadingPayments(true);
    setPaymentError("");

    try {
      const res = await paymentAPI.listByBill(billId);
      setBillPayments(res.data.payments || res.data.data || []);

      if (res.data?.bill) {
        setPaymentBill((prev) =>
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
        err.response?.data?.message || "Failed to load payment records."
      );
    } finally {
      setLoadingPayments(false);
    }
  };

  const openPaymentsModal = async (bill) => {
    const billId = getBillId(bill);
    setPaymentBill(bill);
    setBillPayments([]);
    setPaymentError("");
    setPaymentSuccess("");
    resetPaymentForm();
    await fetchBillPayments(billId);
  };

  const startEditPayment = (payment) => {
    setPaymentError("");
    setPaymentSuccess("");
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
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (!paymentBill) return;

    setPaymentError("");
    setPaymentSuccess("");

    const billId = getBillId(paymentBill);
    const parsedAmount = parseFloat(paymentForm.amount);

    if (!paymentForm.payment_date) {
      setPaymentError("Payment date is required.");
      return;
    }

    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setPaymentError("Payment amount must be greater than zero.");
      return;
    }

    const currentPending = getBillPending(paymentBill);
    const maxAllowed = editingPayment
      ? round2(currentPending + Number(editingPayment.amount || 0))
      : currentPending;

    if (round2(parsedAmount) > maxAllowed) {
      setPaymentError(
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
        setPaymentBill((prev) => mergeBillSummary(prev, res.data.bill));
        setBills((prev) =>
          prev.map((b) =>
            getBillId(b) === billId ? mergeBillSummary(b, res.data.bill) : b
          )
        );
      }

      const wasEdit = Boolean(editingPayment);
      resetPaymentForm();
      await fetchBillPayments(billId);
      setPaymentSuccess(
        res.data?.message ||
          (wasEdit ? "Payment updated successfully!" : "Payment added successfully!")
      );
    } catch (err) {
      setPaymentError(
        err.response?.data?.message ||
          "Unable to save payment. Please check the entered values."
      );
    } finally {
      setSavingPayment(false);
    }
  };

  // ==================== VISITS SPLIT MODAL HANDLERS ====================
  const resetVisitForm = () => {
    setEditingVisit(null);
    setVisitForm({
      visitor_person_name: "",
      visit_date: new Date().toISOString().split("T")[0],
      remarks: "",
    });
  };

  const fetchBillVisits = async (billId) => {
    setLoadingVisits(true);
    setVisitError("");

    try {
      const res = await visitAPI.listByBill(billId);
      setBillVisits(res.data.visits || res.data.data || []);
    } catch (err) {
      setVisitError(
        err.response?.data?.message || "Failed to load visit records."
      );
    } finally {
      setLoadingVisits(false);
    }
  };

  const openVisitsModal = async (bill) => {
    const billId = getBillId(bill);
    setVisitBill(bill);
    setBillVisits([]);
    setVisitError("");
    setVisitSuccess("");
    resetVisitForm();
    await fetchBillVisits(billId);
  };

  const startEditVisit = (visit) => {
    setVisitError("");
    setVisitSuccess("");
    setEditingVisit(visit);
    setVisitForm({
      visitor_person_name: visit.visitor_person_name || "",
      visit_date: toDateInputValue(visit.visit_date),
      remarks: visit.remarks || "",
    });
  };

  const handleSaveVisit = async (e) => {
    e.preventDefault();
    if (!visitBill) return;

    setVisitError("");
    setVisitSuccess("");

    const billId = getBillId(visitBill);
    const trimmedName = visitForm.visitor_person_name.trim();
    const trimmedRemarks = visitForm.remarks.trim();

    if (!trimmedName) {
      setVisitError("Visitor Name is required.");
      return;
    }

    if (!visitForm.visit_date) {
      setVisitError("Visit Date is required.");
      return;
    }

    setSavingVisit(true);

    try {
      let res;
      if (editingVisit) {
        const payload = {};
        const originalName = (editingVisit.visitor_person_name || "").trim();
        const originalDate = toDateInputValue(editingVisit.visit_date);
        const originalRemarks = (editingVisit.remarks || "").trim();

        if (trimmedName !== originalName) {
          payload.visitor_person_name = trimmedName;
        }
        if (visitForm.visit_date !== originalDate) {
          payload.visit_date = visitForm.visit_date;
        }
        if (trimmedRemarks !== originalRemarks) {
          payload.remarks = trimmedRemarks || null;
        }

        if (Object.keys(payload).length === 0) {
          setVisitError(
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
        if (trimmedRemarks) {
          payload.remarks = trimmedRemarks;
        }
        res = await visitAPI.create(billId, payload);
      }

      const wasEdit = Boolean(editingVisit);
      resetVisitForm();
      await fetchBillVisits(billId);
      setVisitSuccess(
        res.data?.message ||
          (wasEdit
            ? "Visit record updated successfully!"
            : "Visit record created successfully!")
      );
    } catch (err) {
      setVisitError(
        err.response?.data?.message ||
          "Unable to save visit record. Please check the entered values."
      );
    } finally {
      setSavingVisit(false);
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
  const openDocumentDrawer = async (bill) => {
    const billId = getBillId(bill);
    setSelectedBill(bill);
    setDocuments([]);
    setSelectedFile(null);
    setDocName("");
    setDocDate(new Date().toISOString().split("T")[0]);
    setDocError("");
    setDocSuccess("");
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

      const fileInput = document.getElementById("s3-doc-input");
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

  const formatCurrency = (val) => {
    const num = Number(val || 0);
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(num);
  };

  const getStatusBadge = (bill) => {
    const amount = Number(bill.amount || 0);
    const received = Number(bill.received || 0);
    const status = (bill.status || "").toLowerCase();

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
          Partial
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[11px] font-medium">
        Pending
      </span>
    );
  };

  const paymentBillPending = getBillPending(paymentBill);
  const paymentModalMaxAllowed = editingPayment
    ? round2(paymentBillPending + Number(editingPayment.amount || 0))
    : paymentBillPending;

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-sentinel-dark">
            Bills, Payments & S3 Document Vault
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Track advertising invoices, payment installments, follow-up visits, and
            pending balances • Total Bills: {pagination.total}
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

      {/* Search & Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-gray-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by bill number or customer name..."
              className="pl-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-sentinel-dark text-white text-sm font-medium hover:bg-gray-800 cursor-pointer"
          >
            Search
          </button>
          {(searchQuery || statusFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("");
                fetchBills("", "");
              }}
              className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm text-gray-600 hover:bg-gray-50 cursor-pointer"
            >
              Reset
            </button>
          )}
        </form>

        {/* Status Filter */}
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
      </div>

      {/* Bills Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">
            Loading bills...
          </div>
        ) : bills.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            No bills found. Click <strong>Create Bill</strong> to record an invoice.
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
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {bills.map((bill) => {
                  const rowId = getBillId(bill);
                  const pending = getBillPending(bill);
                  return (
                    <tr key={rowId} className="hover:bg-gray-50">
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
                        className="py-3 px-4 text-gray-600 max-w-50 truncate"
                        title={bill.remark || bill.remarks || ""}
                      >
                        {bill.remark || bill.remarks || "—"}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPaymentsModal(bill)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark transition cursor-pointer"
                          >
                            <CreditCard className="h-3.5 w-3.5 text-sentinel-orange" />
                            <span>Payments</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openVisitsModal(bill)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark transition cursor-pointer"
                          >
                            <MapPin className="h-3.5 w-3.5 text-sentinel-orange" />
                            <span>Visits</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditBillModal(bill)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark transition cursor-pointer"
                          >
                            <Pencil className="h-3 w-3 text-sentinel-orange" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openDocumentDrawer(bill)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark transition cursor-pointer"
                          >
                            <Paperclip className="h-3.5 w-3.5 text-sentinel-orange" />
                            <span>Documents</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE BILL MODAL (SEARCHABLE CUSTOMER DROPDOWN + NO RECEIVED FIELD) */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-md w-full p-6">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-sentinel-dark">
                  Create New Advertising Bill
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  New bills start as Pending; record payments from the Payments button.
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
              {/* Searchable Customer Dropdown */}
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

      {/* EDIT BILL MODAL (NO RECEIVED FIELD) */}
      {editingBill && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-md w-full p-6">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-sentinel-dark">
                  Edit Bill • {editingBill.bill_number}
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {editingBill.customer_name || `Customer #${editingBill.customer_id}`} •
                  Manage payments via the Payments button.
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
      )}

      {/* PAYMENTS SPLIT MODAL (LEFT = HISTORY, RIGHT = ADD/EDIT PAYMENT) */}
      {paymentBill && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white w-full max-w-5xl max-h-[88vh] rounded-xl flex flex-col shadow-xl border border-gray-200 overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between gap-3 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-sentinel-dark">
                    Payments • {paymentBill.bill_number}
                  </h3>
                  {getStatusBadge(paymentBill)}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {paymentBill.customer_name ||
                    `Customer #${paymentBill.customer_id}`}{" "}
                  • Billed:{" "}
                  <strong className="font-mono">
                    {formatCurrency(paymentBill.amount)}
                  </strong>{" "}
                  • Received:{" "}
                  <strong className="font-mono text-green-700">
                    {formatCurrency(paymentBill.received)}
                  </strong>{" "}
                  • Pending:{" "}
                  <strong className="font-mono text-red-700">
                    {formatCurrency(paymentBillPending)}
                  </strong>
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPaymentBill(null);
                  resetPaymentForm();
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Split Body */}
            <div className="flex-1 overflow-y-auto md:overflow-hidden grid grid-cols-1 md:grid-cols-12">
              {/* LEFT SIDE: Payment History List */}
              <div className="md:col-span-7 p-5 md:border-r border-gray-200 flex flex-col md:overflow-hidden bg-gray-50/50">
                <div className="flex items-center justify-between mb-3 shrink-0">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Recorded Payments ({billPayments.length})
                  </h4>
                  {editingPayment && (
                    <button
                      type="button"
                      onClick={resetPaymentForm}
                      className="text-[11px] font-semibold text-sentinel-orange hover:underline cursor-pointer"
                    >
                      + Switch to New Payment
                    </button>
                  )}
                </div>

                {loadingPayments ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading payment records...</span>
                  </div>
                ) : billPayments.length === 0 ? (
                  <div className="py-10 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-lg bg-white">
                    No payments recorded for this bill yet.
                  </div>
                ) : (
                  <ul className="space-y-2.5 md:flex-1 md:overflow-y-auto pr-1">
                    {billPayments.map((payment) => {
                      const isEditingThis = editingPayment?.id === payment.id;
                      return (
                        <li
                          key={payment.id}
                          className={`p-3.5 rounded-lg border bg-white transition ${
                            isEditingThis
                              ? "border-sentinel-orange ring-1 ring-sentinel-orange/40"
                              : "border-gray-200 hover:border-sentinel-orange/50"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold font-mono text-green-700">
                                  {formatCurrency(payment.amount)}
                                </span>
                                {payment.payment_mode && (
                                  <span className="px-2 py-0.5 rounded-full bg-gray-100 text-sentinel-dark text-[10px] font-semibold">
                                    {payment.payment_mode}
                                  </span>
                                )}
                                <span className="text-[11px] text-gray-500">
                                  {payment.payment_date
                                    ? new Date(
                                        payment.payment_date
                                      ).toLocaleDateString("en-IN")
                                    : "—"}
                                </span>
                              </div>

                              <div className="text-[11px] text-gray-600 flex flex-wrap gap-x-3 gap-y-0.5">
                                {payment.bank_name && (
                                  <span>Bank: {payment.bank_name}</span>
                                )}
                                {payment.payment_reference_id && (
                                  <span className="font-mono">
                                    Ref: {payment.payment_reference_id}
                                  </span>
                                )}
                              </div>

                              {payment.remarks && (
                                <p className="text-[11px] text-gray-500">
                                  {payment.remarks}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => startEditPayment(payment)}
                              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark cursor-pointer"
                            >
                              <Pencil className="h-3 w-3 text-sentinel-orange" />
                              <span>Edit</span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* RIGHT SIDE: Add / Edit Payment Form */}
              <div className="md:col-span-5 p-5 bg-white md:overflow-y-auto space-y-3">
                <form
                  onSubmit={handleSavePayment}
                  className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-sentinel-dark">
                      {editingPayment
                        ? `Edit Payment #${editingPayment.id}`
                        : "Record New Payment"}
                    </div>
                    {editingPayment && (
                      <button
                        type="button"
                        onClick={resetPaymentForm}
                        className="text-[11px] text-gray-500 hover:text-sentinel-dark cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  {!editingPayment && paymentBillPending <= 0 ? (
                    <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-xs text-green-800">
                      This bill is fully paid. Click <strong>Edit</strong> on an
                      existing payment on the left if you need to adjust a record.
                    </div>
                  ) : (
                    <>
                      <div className="text-[11px] text-gray-500">
                        Max allowed:{" "}
                        <strong className="font-mono text-sentinel-dark">
                          {formatCurrency(paymentModalMaxAllowed)}
                        </strong>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-gray-700 mb-1">
                            Payment Date *
                          </label>
                          <input
                            type="date"
                            required
                            value={paymentForm.payment_date}
                            onChange={(e) =>
                              setPaymentForm({
                                ...paymentForm,
                                payment_date: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-gray-700 mb-1">
                            Amount (₹) *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            max={
                              paymentModalMaxAllowed > 0
                                ? paymentModalMaxAllowed
                                : undefined
                            }
                            required
                            value={paymentForm.amount}
                            onChange={(e) =>
                              setPaymentForm({
                                ...paymentForm,
                                amount: e.target.value,
                              })
                            }
                            placeholder="15000"
                            className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-gray-700 mb-1">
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
                            className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                          >
                            <option value="">Optional</option>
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
                          <label className="block text-[11px] font-medium text-gray-700 mb-1">
                            Bank Name
                          </label>
                          <input
                            type="text"
                            value={paymentForm.bank_name}
                            onChange={(e) =>
                              setPaymentForm({
                                ...paymentForm,
                                bank_name: e.target.value,
                              })
                            }
                            placeholder="e.g. SBI"
                            className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-gray-700 mb-1">
                          Reference / UTR ID
                        </label>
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
                          className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-gray-700 mb-1">
                          Remarks
                        </label>
                        <textarea
                          rows={2}
                          value={paymentForm.remarks}
                          onChange={(e) =>
                            setPaymentForm({
                              ...paymentForm,
                              remarks: e.target.value,
                            })
                          }
                          placeholder="Optional payment note..."
                          className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={savingPayment}
                        className="w-full py-2 px-4 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {savingPayment ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Saving...</span>
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" />
                            <span>
                              {editingPayment ? "Update Payment" : "Save Payment"}
                            </span>
                          </>
                        )}
                      </button>
                    </>
                  )}
                </form>

                {paymentSuccess && (
                  <div className="p-3 rounded-lg bg-green-50 border border-green-300 flex items-center gap-2 text-xs text-green-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{paymentSuccess}</span>
                  </div>
                )}

                {paymentError && (
                  <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{paymentError}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VISITS SPLIT MODAL (LEFT = VISIT LOG, RIGHT = ADD/EDIT VISIT) */}
      {visitBill && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white w-full max-w-4xl max-h-[85vh] rounded-xl flex flex-col shadow-xl border border-gray-200 overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between gap-3 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-sentinel-dark">
                    Visits • {visitBill.bill_number}
                  </h3>
                  {getStatusBadge(visitBill)}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {visitBill.customer_name || `Customer #${visitBill.customer_id}`} •
                  Pending Due:{" "}
                  <strong className="font-mono text-red-700">
                    {formatCurrency(getBillPending(visitBill))}
                  </strong>
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setVisitBill(null);
                  resetVisitForm();
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Split Body */}
            <div className="flex-1 overflow-y-auto md:overflow-hidden grid grid-cols-1 md:grid-cols-12">
              {/* LEFT SIDE: Visit History List */}
              <div className="md:col-span-7 p-5 md:border-r border-gray-200 flex flex-col md:overflow-hidden bg-gray-50/50">
                <div className="flex items-center justify-between mb-3 shrink-0">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Recorded Visits ({billVisits.length})
                  </h4>
                  {editingVisit && (
                    <button
                      type="button"
                      onClick={resetVisitForm}
                      className="text-[11px] font-semibold text-sentinel-orange hover:underline cursor-pointer"
                    >
                      + Switch to New Visit
                    </button>
                  )}
                </div>

                {loadingVisits ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading visit records...</span>
                  </div>
                ) : billVisits.length === 0 ? (
                  <div className="py-10 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-lg bg-white">
                    No visits logged for this bill yet.
                  </div>
                ) : (
                  <ul className="space-y-2.5 md:flex-1 md:overflow-y-auto pr-1">
                    {billVisits.map((visit) => {
                      const isEditingThis = editingVisit?.id === visit.id;
                      return (
                        <li
                          key={visit.id}
                          className={`p-3.5 rounded-lg border bg-white transition ${
                            isEditingThis
                              ? "border-sentinel-orange ring-1 ring-sentinel-orange/40"
                              : "border-gray-200 hover:border-sentinel-orange/50"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-sentinel-dark">
                                  {visit.visitor_person_name}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-orange-50 text-sentinel-orange text-[10px] font-semibold">
                                  {visit.visit_date
                                    ? new Date(visit.visit_date).toLocaleDateString(
                                        "en-IN"
                                      )
                                    : "—"}
                                </span>
                              </div>

                              {visit.remarks && (
                                <p className="text-xs text-gray-600 whitespace-pre-wrap">
                                  {visit.remarks}
                                </p>
                              )}

                              {(visit.updated_at || visit.created_at) && (
                                <div className="text-[10px] text-gray-400">
                                  Updated:{" "}
                                  {new Date(
                                    visit.updated_at || visit.created_at
                                  ).toLocaleString("en-IN")}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => startEditVisit(visit)}
                              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark cursor-pointer"
                            >
                              <Pencil className="h-3 w-3 text-sentinel-orange" />
                              <span>Edit</span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* RIGHT SIDE: Log / Edit Visit Form */}
              <div className="md:col-span-5 p-5 bg-white md:overflow-y-auto space-y-3">
                <form
                  onSubmit={handleSaveVisit}
                  className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-sentinel-dark">
                      {editingVisit
                        ? `Edit Visit #${editingVisit.id}`
                        : "Log New Visit"}
                    </div>
                    {editingVisit && (
                      <button
                        type="button"
                        onClick={resetVisitForm}
                        className="text-[11px] text-gray-500 hover:text-sentinel-dark cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gray-700 mb-1">
                      Visitor Name *
                    </label>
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
                      className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gray-700 mb-1">
                      Visit Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={visitForm.visit_date}
                      onChange={(e) =>
                        setVisitForm({ ...visitForm, visit_date: e.target.value })
                      }
                      className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gray-700 mb-1">
                      Remarks
                    </label>
                    <textarea
                      rows={3}
                      value={visitForm.remarks}
                      onChange={(e) =>
                        setVisitForm({ ...visitForm, remarks: e.target.value })
                      }
                      placeholder="Notes from the visit, person met, next follow-up date..."
                      className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingVisit}
                    className="w-full py-2 px-4 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {savingVisit ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          {editingVisit ? "Update Visit" : "Save Visit"}
                        </span>
                      </>
                    )}
                  </button>
                </form>

                {visitSuccess && (
                  <div className="p-3 rounded-lg bg-green-50 border border-green-300 flex items-center gap-2 text-xs text-green-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{visitSuccess}</span>
                  </div>
                )}

                {visitError && (
                  <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{visitError}</span>
                  </div>
                )}
              </div>
            </div>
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

      {/* S3 DOCUMENTS SPLIT MODAL */}
      {selectedBill && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white w-full max-w-4xl max-h-[85vh] rounded-xl flex flex-col shadow-xl border border-gray-200 overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-sentinel-dark">
                  S3 Documents • {selectedBill.bill_number}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {selectedBill.customer_name ||
                    `Customer #${selectedBill.customer_id}`}{" "}
                  • {formatCurrency(selectedBill.amount)}
                </p>
              </div>
              <button
                onClick={() => {
                  setSelectedBill(null);
                  setEditingDoc(null);
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Split Body: Left = Attached Files, Right = Upload Form */}
            <div className="flex-1 overflow-y-auto md:overflow-hidden grid grid-cols-1 md:grid-cols-12">
              {/* LEFT SIDE: Scrollable Attached Files List */}
              <div className="md:col-span-7 p-5 md:border-r border-gray-200 flex flex-col md:overflow-hidden bg-gray-50/50">
                <div className="flex items-center justify-between mb-3 shrink-0">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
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
                  <ul className="space-y-2 md:flex-1 md:overflow-y-auto pr-1">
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
                                  ? new Date(doc.created_at).toLocaleString("en-IN")
                                  : "Stored in AWS S3"}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditDocModal(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-medium text-sentinel-dark cursor-pointer"
                            >
                              <Pencil className="h-3 w-3 text-sentinel-orange" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleViewDocument(doc)}
                              disabled={openingDocId === docId}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sentinel-dark text-white text-[11px] font-medium hover:bg-gray-800 disabled:opacity-50 cursor-pointer"
                            >
                              <span>
                                {openingDocId === docId ? "Opening..." : "View"}
                              </span>
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* RIGHT SIDE: Upload Form */}
              <div className="md:col-span-5 p-5 flex flex-col justify-start space-y-4 bg-white md:overflow-y-auto">
                <form
                  onSubmit={handleUploadDocument}
                  className="p-4 rounded-xl bg-gray-50 border border-dashed border-gray-300 space-y-3"
                >
                  <div className="text-xs font-semibold text-sentinel-dark">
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
                      className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gray-700 mb-1">
                      Document Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={docDate}
                      onChange={(e) => setDocDate(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gray-700 mb-1">
                      Select File (PDF / Image) *
                    </label>
                    <input
                      id="s3-doc-input"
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
                    className="w-full py-2 px-4 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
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
    </div>
  );
}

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
} from "lucide-react";
import { billAPI, customerAPI, documentAPI } from "../services/api";

export default function Bills() {
  // Bills list & filters
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });

  // Customers list for Create Bill dropdown
  const [customers, setCustomers] = useState([]);

  // Global notifications
  const [successMsg, setSuccessMsg] = useState("");
  const [pageError, setPageError] = useState("");

  // Create Bill Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [billForm, setBillForm] = useState({
    customer_id: "",
    bill_number: "",
    bill_date: new Date().toISOString().split("T")[0],
    amount: "",
    received: "0",
    remarks: "",
  });
  const [creatingBill, setCreatingBill] = useState(false);
  const [modalError, setModalError] = useState("");

  // Edit Bill Modal state
  const [editingBill, setEditingBill] = useState(null);
  const [editBillForm, setEditBillForm] = useState({
    bill_number: "",
    bill_date: "",
    amount: "",
    received: "0",
    remarks: "",
  });
  const [updatingBill, setUpdatingBill] = useState(false);
  const [editBillError, setEditBillError] = useState("");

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

  const fetchCustomerOptions = async () => {
    try {
      const res = await customerAPI.search();
      setCustomers(res.data.customers || []);
    } catch (err) {
      console.error("Failed to load customers for dropdown:", err);
    }
  };

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;
    fetchBills("", "");
    fetchCustomerOptions();
  }, []);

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

    const parsedAmount = parseFloat(billForm.amount);
    const parsedReceived = parseFloat(billForm.received || 0);
    if (parsedReceived > parsedAmount) {
      setModalError("Amount received cannot exceed the total bill amount.");
      return;
    }

    setCreatingBill(true);

    try {
      const payload = {
        customer_id: Number(billForm.customer_id),
        bill_number: billForm.bill_number.trim(),
        bill_date: billForm.bill_date,
        amount: parsedAmount,
        received: parsedReceived,
        remarks: billForm.remarks.trim(),
      };

      const res = await billAPI.create(payload);
      setSuccessMsg(res.data.message || "Bill created successfully!");
      setBillForm({
        customer_id: "",
        bill_number: "",
        bill_date: new Date().toISOString().split("T")[0],
        amount: "",
        received: "0",
        remarks: "",
      });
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

  // ==================== EDIT BILL HANDLERS ====================
  const getBillId = (bill) => bill?.bill_id || bill?.id;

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
      received:
        bill.received !== undefined && bill.received !== null
          ? String(Number(bill.received))
          : "0",
      remarks: bill.remarks ?? bill.remark ?? "",
    });
  };

  const handleUpdateBill = async (e) => {
    e.preventDefault();
    if (!editingBill) return;

    setEditBillError("");

    const parsedAmount = parseFloat(editBillForm.amount);
    const parsedReceived = parseFloat(editBillForm.received || 0);

    if (Number.isNaN(parsedAmount) || parsedAmount < 0) {
      setEditBillError("Please enter a valid total amount.");
      return;
    }
    if (Number.isNaN(parsedReceived) || parsedReceived < 0) {
      setEditBillError("Please enter a valid received amount.");
      return;
    }
    if (parsedReceived > parsedAmount) {
      setEditBillError("Amount received cannot exceed the total bill amount.");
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

    if (parsedAmount !== Number(editingBill.amount || 0)) {
      payload.amount = parsedAmount;
    }

    if (parsedReceived !== Number(editingBill.received || 0)) {
      payload.received = parsedReceived;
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

  return (
    <div className="space-y-6">
      {/* Header & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-sentinel-dark">
            Bills & S3 Document Vault
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Track advertising invoices and pending balances • Total Bills:{" "}
            {pagination.total}
          </p>
        </div>

        <button
          onClick={() => {
            setModalError("");
            fetchCustomerOptions();
            setShowCreateModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-sm font-semibold transition cursor-pointer"
        >
          <FilePlus className="h-4 w-4" />
          <span>Create Bill</span>
        </button>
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
                  const pending =
                    bill.pending !== undefined
                      ? Number(bill.pending)
                      : Math.max(
                          0,
                          Number(bill.amount || 0) - Number(bill.received || 0)
                        );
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

      {/* CREATE BILL MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-md w-full p-6">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-sentinel-dark">
                Create New Advertising Bill
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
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
              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  Customer / Department *
                </label>
                <div className="mt-1 relative">
                  <Building2 className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <select
                    required
                    value={billForm.customer_id}
                    onChange={(e) =>
                      setBillForm({ ...billForm, customer_id: e.target.value })
                    }
                    className="pl-9 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  >
                    <option value="">Select registered customer...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.customer_name} (#{c.id})
                      </option>
                    ))}
                  </select>
                </div>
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-sentinel-dark">
                    Total Amount (₹) *
                  </label>
                  <div className="mt-1 relative">
                    <IndianRupee className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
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
                    Amount Received (₹)
                  </label>
                  <div className="mt-1 relative">
                    <IndianRupee className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={billForm.received}
                      onChange={(e) =>
                        setBillForm({ ...billForm, received: e.target.value })
                      }
                      placeholder="0"
                      className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>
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
                  onClick={() => setShowCreateModal(false)}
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

      {/* EDIT BILL MODAL */}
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
                  Pending and status recalculate automatically.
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-sentinel-dark">
                    Total Amount (₹) *
                  </label>
                  <div className="mt-1 relative">
                    <IndianRupee className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={editBillForm.amount}
                      onChange={(e) =>
                        setEditBillForm({ ...editBillForm, amount: e.target.value })
                      }
                      className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-sentinel-dark">
                    Amount Received (₹)
                  </label>
                  <div className="mt-1 relative">
                    <IndianRupee className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={editBillForm.received}
                      onChange={(e) =>
                        setEditBillForm({
                          ...editBillForm,
                          received: e.target.value,
                        })
                      }
                      className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                    />
                  </div>
                </div>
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

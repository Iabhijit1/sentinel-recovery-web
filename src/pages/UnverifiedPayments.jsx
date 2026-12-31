import React, { useState, useEffect, useRef } from "react";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  ArrowRightLeft,
  Building2,
  Calendar,
  IndianRupee,
  Landmark,
  Hash,
  AlertCircle,
  CheckCircle2,
  X,
  Loader2,
  ChevronDown,
  FileText,
  CreditCard,
} from "lucide-react";
import {
  customerAPI,
  billAPI,
  paymentAPI,
  unverifiedPaymentAPI,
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

const getTodayLocalDate = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const round2 = (num) => Math.round((Number(num) + Number.EPSILON) * 100) / 100;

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

const formatCurrency = (val) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(val || 0));

const formatCustomerLabel = (customer) => {
  if (!customer) return "";
  const contact = (customer.contact_person_name || "").trim();
  return contact ? `${customer.customer_name} (${contact})` : customer.customer_name;
};

const getBillId = (bill) => bill?.bill_id || bill?.id;

const getBillPending = (bill) => {
  if (!bill) return 0;
  if (bill.pending !== undefined && bill.pending !== null) {
    return round2(Number(bill.pending));
  }
  return round2(Math.max(0, Number(bill.amount || 0) - Number(bill.received || 0)));
};

export default function UnverifiedPayments() {
  const todayDate = getTodayLocalDate();

  // Main Customer Selector (auto-loads unverified payments on select)
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerSearchTerm, setCustomerSearchTerm] = useState("");
  const [customerOptions, setCustomerOptions] = useState([]);
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const customerDropdownRef = useRef(null);
  const customerReqRef = useRef(0);

  // Unverified Payments List
  const [payments, setPayments] = useState([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [pageError, setPageError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  // Add / Edit Unverified Payment Modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    customer_id: "",
    payment_date: todayDate,
    amount: "",
    payment_mode: "NEFT",
    bank_name: "",
    payment_reference_id: "",
    remarks: "",
  });
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentModalError, setPaymentModalError] = useState("");

  // Edit Modal Customer Reassign Dropdown
  const [editCustomerTerm, setEditCustomerTerm] = useState("");
  const [editCustomerOptions, setEditCustomerOptions] = useState([]);
  const [editCustomerOpen, setEditCustomerOpen] = useState(false);
  const [loadingEditCustomers, setLoadingEditCustomers] = useState(false);
  const editCustomerRef = useRef(null);
  const editCustomerReqRef = useRef(0);

  // Migrate to Bill(s) Modal
  const [migratingPayment, setMigratingPayment] = useState(null);
  const [billSearchQuery, setBillSearchQuery] = useState("");
  const [billSearchResults, setBillSearchResults] = useState([]);
  const [searchingBills, setSearchingBills] = useState(false);
  const [allocations, setAllocations] = useState([]); // [{ bill, amount }]
  const [migrating, setMigrating] = useState(false);
  const [migrateError, setMigrateError] = useState("");

  // Fetch customer options for main selector
  const fetchCustomerOptions = async (q = "") => {
    const reqId = ++customerReqRef.current;
    setLoadingCustomers(true);
    try {
      const params = { page: 1, limit: 20 };
      if (q.trim()) params.q = q.trim();
      const res = await customerAPI.search(params);
      if (reqId === customerReqRef.current) {
        setCustomerOptions(res.data.customers || []);
      }
    } catch (err) {
      console.error("Failed to load customers:", err);
    } finally {
      if (reqId === customerReqRef.current) {
        setLoadingCustomers(false);
      }
    }
  };

  // Fetch customer options for Edit modal customer reassignment
  const fetchEditCustomerOptions = async (q = "") => {
    const reqId = ++editCustomerReqRef.current;
    setLoadingEditCustomers(true);
    try {
      const params = { page: 1, limit: 20 };
      if (q.trim()) params.q = q.trim();
      const res = await customerAPI.search(params);
      if (reqId === editCustomerReqRef.current) {
        setEditCustomerOptions(res.data.customers || []);
      }
    } catch (err) {
      console.error("Failed to load customers:", err);
    } finally {
      if (reqId === editCustomerReqRef.current) {
        setLoadingEditCustomers(false);
      }
    }
  };

  // Debounced search for main customer selector
  useEffect(() => {
    if (selectedCustomer && customerSearchTerm === formatCustomerLabel(selectedCustomer)) {
      return;
    }
    const delay = customerSearchTerm.trim() ? 250 : 0;
    const timer = setTimeout(() => {
      fetchCustomerOptions(customerSearchTerm);
    }, delay);
    return () => clearTimeout(timer);
  }, [customerSearchTerm, selectedCustomer]);

  // Debounced search for edit modal customer reassignment
  useEffect(() => {
    if (!showPaymentModal || !editingPayment) return;
    const delay = editCustomerTerm.trim() ? 250 : 0;
    const timer = setTimeout(() => {
      fetchEditCustomerOptions(editCustomerTerm);
    }, delay);
    return () => clearTimeout(timer);
  }, [showPaymentModal, editingPayment, editCustomerTerm]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        customerDropdownRef.current &&
        !customerDropdownRef.current.contains(e.target)
      ) {
        setCustomerDropdownOpen(false);
      }
      if (editCustomerRef.current && !editCustomerRef.current.contains(e.target)) {
        setEditCustomerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Load all unverified payments by default (no customer selected)
  const loadAllUnverifiedPayments = async () => {
    setLoadingPayments(true);
    setPageError("");
    try {
      const res = await unverifiedPaymentAPI.listAll();
      const list = res.data?.payments || res.data?.data || [];
      setPayments(Array.isArray(list) ? list : []);
    } catch (err) {
      setPageError(
        err.response?.data?.message || "Failed to load unverified payments."
      );
      setPayments([]);
    } finally {
      setLoadingPayments(false);
    }
  };

  useEffect(() => {
    loadAllUnverifiedPayments();
  }, []);

  // Load unverified payments for a customer
  const loadUnverifiedPayments = async (customerId) => {
    if (!customerId) return;
    setLoadingPayments(true);
    setPageError("");
    try {
      const res = await unverifiedPaymentAPI.listByCustomer(customerId);
      setPayments(res.data.payments || []);
    } catch (err) {
      setPageError(
        err.response?.data?.message || "Failed to load unverified payments."
      );
      setPayments([]);
    } finally {
      setLoadingPayments(false);
    }
  };

  const refreshCurrentPayments = async () => {
    if (selectedCustomer) {
      await loadUnverifiedPayments(selectedCustomer.id);
    } else {
      await loadAllUnverifiedPayments();
    }
  };

  const handleSelectCustomer = (customer) => {
    setSelectedCustomer(customer);
    setCustomerSearchTerm(formatCustomerLabel(customer));
    setCustomerDropdownOpen(false);
    setSuccessMsg("");
    setPageError("");
    loadUnverifiedPayments(customer.id);
  };

  const handleClearCustomer = () => {
    setSelectedCustomer(null);
    setCustomerSearchTerm("");
    setPageError("");
    setSuccessMsg("");
    setCustomerDropdownOpen(false);
    loadAllUnverifiedPayments();
  };

  // ==================== ADD / EDIT UNVERIFIED PAYMENT ====================
  const openAddModal = () => {
    if (!selectedCustomer) return;
    setEditingPayment(null);
    setPaymentModalError("");
    setPaymentForm({
      customer_id: String(selectedCustomer.id),
      payment_date: todayDate,
      amount: "",
      payment_mode: "NEFT",
      bank_name: "",
      payment_reference_id: "",
      remarks: "",
    });
    setShowPaymentModal(true);
  };

  const openEditModal = (payment) => {
    setEditingPayment(payment);
    setPaymentModalError("");
    setPaymentForm({
      customer_id: String(payment.customer_id || selectedCustomer?.id || ""),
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
    setEditCustomerTerm(
      selectedCustomer
        ? formatCustomerLabel(selectedCustomer)
        : payment.customer_name || `Customer #${payment.customer_id}`
    );
    setEditCustomerOpen(false);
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
    setPaymentModalError("");
    setSuccessMsg("");

    const parsedAmount = parseFloat(paymentForm.amount);
    if (!paymentForm.payment_date) {
      setPaymentModalError("Payment date is required.");
      return;
    }
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setPaymentModalError("Payment amount must be greater than zero.");
      return;
    }

    setSavingPayment(true);
    try {
      if (editingPayment) {
        if (!paymentForm.customer_id) {
          setPaymentModalError("Please select a valid customer.");
          setSavingPayment(false);
          return;
        }
        const payload = {
          customer_id: Number(paymentForm.customer_id),
          payment_date: paymentForm.payment_date,
          amount: parsedAmount,
          payment_mode: paymentForm.payment_mode.trim() || null,
          bank_name: paymentForm.bank_name.trim() || null,
          payment_reference_id: paymentForm.payment_reference_id.trim() || null,
          remarks: paymentForm.remarks.trim() || null,
        };
        const res = await unverifiedPaymentAPI.update(editingPayment.id, payload);
        setSuccessMsg(res.data?.message || "Unverified payment updated successfully!");
      } else {
        const payload = {
          payment_date: paymentForm.payment_date,
          amount: parsedAmount,
          payment_mode: paymentForm.payment_mode.trim() || null,
          bank_name: paymentForm.bank_name.trim() || null,
          payment_reference_id: paymentForm.payment_reference_id.trim() || null,
          remarks: paymentForm.remarks.trim() || null,
        };
        const res = await unverifiedPaymentAPI.create(selectedCustomer.id, payload);
        setSuccessMsg(res.data?.message || "Unverified payment created successfully!");
      }

      setShowPaymentModal(false);
      setEditingPayment(null);
      await refreshCurrentPayments();
    } catch (err) {
      setPaymentModalError(
        err.response?.data?.message || "Unable to save unverified payment."
      );
    } finally {
      setSavingPayment(false);
    }
  };

  // ==================== HARD DELETE UNVERIFIED PAYMENT ====================
  const handleDeletePayment = async (payment) => {
    const confirmed = window.confirm(
      `Permanently delete this unverified payment of ${formatCurrency(
        payment.amount
      )}?\n\nThis is a permanent delete and cannot be restored from Recycle Bin.`
    );
    if (!confirmed) return;

    setDeletingId(payment.id);
    setPageError("");
    setSuccessMsg("");
    try {
      const res = await unverifiedPaymentAPI.remove(payment.id);
      setSuccessMsg(
        res.data?.message || "Unverified payment permanently deleted."
      );
      await refreshCurrentPayments();
    } catch (err) {
      setPageError(
        err.response?.data?.message || "Unable to delete unverified payment."
      );
    } finally {
      setDeletingId(null);
    }
  };

  // ==================== MIGRATE TO BILL(S) ====================
  const searchCustomerBills = async (customerId, billNumber = "") => {
    setSearchingBills(true);
    setMigrateError("");
    try {
      const params = { customer_id: customerId, page: 1, limit: 20 };
      if (billNumber.trim()) {
        params.bill_number = billNumber.trim();
      }
      const res = await billAPI.search(params);
      const list = res.data.bills || res.data.data || [];
      // Only show bills that still have pending due
      setBillSearchResults(list.filter((b) => getBillPending(b) > 0));
    } catch (err) {
      setMigrateError(
        err.response?.data?.message || "Failed to search customer bills."
      );
      setBillSearchResults([]);
    } finally {
      setSearchingBills(false);
    }
  };

  const openMigrateModal = (payment) => {
    setMigratingPayment(payment);
    setBillSearchQuery("");
    setBillSearchResults([]);
    setAllocations([]);
    setMigrateError("");
    const custId = payment.customer_id || selectedCustomer?.id;
    if (custId) {
      searchCustomerBills(custId, "");
    }
  };

  const closeMigrateModal = () => {
    if (migrating) return;
    setMigratingPayment(null);
    setBillSearchQuery("");
    setBillSearchResults([]);
    setAllocations([]);
    setMigrateError("");
  };

  const totalAllocated = round2(
    allocations.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0)
  );
  const migratingTotal = round2(Number(migratingPayment?.amount || 0));
  const remainingUnallocated = round2(migratingTotal - totalAllocated);

  const handleAddBillToAllocation = (bill) => {
    const billId = getBillId(bill);
    if (allocations.some((a) => getBillId(a.bill) === billId)) return;

    const billPending = getBillPending(bill);
    const defaultAmt =
      remainingUnallocated > 0
        ? round2(Math.min(billPending, remainingUnallocated))
        : "";

    setAllocations((prev) => [
      ...prev,
      { bill, amount: defaultAmt === "" ? "" : String(defaultAmt) },
    ]);
    setMigrateError("");
  };

  const handleAllocationAmountChange = (billId, value) => {
    setAllocations((prev) =>
      prev.map((item) =>
        getBillId(item.bill) === billId ? { ...item, amount: value } : item
      )
    );
    setMigrateError("");
  };

  const handleRemoveAllocation = (billId) => {
    setAllocations((prev) =>
      prev.filter((item) => getBillId(item.bill) !== billId)
    );
  };

  const handleConfirmMigrate = async (e) => {
    e.preventDefault();
    if (!migratingPayment) return;

    if (allocations.length === 0) {
      setMigrateError("Select at least one bill to migrate this payment into.");
      return;
    }

    for (const item of allocations) {
      const amt = parseFloat(item.amount);
      const maxBillPending = getBillPending(item.bill);
      if (Number.isNaN(amt) || amt <= 0) {
        setMigrateError(
          `Enter a valid amount greater than 0 for bill ${item.bill.bill_number}.`
        );
        return;
      }
      if (round2(amt) > maxBillPending) {
        setMigrateError(
          `Amount for ${item.bill.bill_number} cannot exceed its pending due (${formatCurrency(
            maxBillPending
          )}).`
        );
        return;
      }
    }

    if (totalAllocated > migratingTotal) {
      setMigrateError(
        `Total allocated (${formatCurrency(
          totalAllocated
        )}) exceeds the unverified payment amount (${formatCurrency(
          migratingTotal
        )}).`
      );
      return;
    }

    setMigrating(true);
    setMigrateError("");

    try {
      // 1. Add real payment record(s) to each selected bill
      for (const item of allocations) {
        const billId = getBillId(item.bill);
        const payload = {
          payment_date: toDateInputValue(migratingPayment.payment_date),
          amount: round2(parseFloat(item.amount)),
        };
        if (migratingPayment.payment_mode) {
          payload.payment_mode = migratingPayment.payment_mode;
        }
        if (migratingPayment.bank_name) {
          payload.bank_name = migratingPayment.bank_name;
        }
        if (migratingPayment.payment_reference_id) {
          payload.payment_reference_id = migratingPayment.payment_reference_id;
        }
        if (migratingPayment.remarks) {
          payload.remarks = migratingPayment.remarks;
        }
        await paymentAPI.add(billId, payload);
      }

      // 2. Remove or reduce the unverified payment record
      const leftover = round2(migratingTotal - totalAllocated);
      if (leftover <= 0) {
        await unverifiedPaymentAPI.remove(migratingPayment.id);
        setSuccessMsg(
          `Migrated ${formatCurrency(totalAllocated)} across ${
            allocations.length
          } bill${allocations.length > 1 ? "s" : ""} and removed from Unverified Payments.`
        );
      } else {
        await unverifiedPaymentAPI.update(migratingPayment.id, {
          amount: leftover,
        });
        setSuccessMsg(
          `Migrated ${formatCurrency(totalAllocated)} across ${
            allocations.length
          } bill${allocations.length > 1 ? "s" : ""}. Remaining ${formatCurrency(
            leftover
          )} kept in Unverified Payments.`
        );
      }

      setMigratingPayment(null);
      setAllocations([]);
      await refreshCurrentPayments();
    } catch (err) {
      setMigrateError(
        err.response?.data?.message ||
          "Migration failed. Please check the bill balances and try again."
      );
      await refreshCurrentPayments();
    } finally {
      setMigrating(false);
    }
  };

  const totalUnverifiedAmount = round2(
    payments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-sentinel-dark">
            Unverified Payments
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Hold incoming customer payments temporarily until matched and migrated to one or more bills.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          disabled={!selectedCustomer}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Add Unverified Payment</span>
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

      {/* Customer Selector Card */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div ref={customerDropdownRef} className="relative flex-1 max-w-lg">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1">
            Select Customer / Department
          </label>
          <div className="relative">
            <Building2 className="h-4 w-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={customerSearchTerm}
              onFocus={() => setCustomerDropdownOpen(true)}
              onChange={(e) => {
                setCustomerSearchTerm(e.target.value);
                if (selectedCustomer) {
                  setSelectedCustomer(null);
                  setPayments([]);
                }
                setCustomerDropdownOpen(true);
              }}
              placeholder="Search customer by name, contact, phone, or GST..."
              autoComplete="off"
              className="pl-9 pr-14 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
            />
            <div className="absolute right-2.5 top-2.5 flex items-center gap-1">
              {loadingCustomers && (
                <Loader2 className="h-4 w-4 text-sentinel-orange animate-spin" />
              )}
              {customerSearchTerm && (
                <button
                  type="button"
                  onClick={handleClearCustomer}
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
            <div className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
              {loadingCustomers && customerOptions.length === 0 ? (
                <div className="px-3 py-4 text-xs text-gray-500 flex items-center justify-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-sentinel-orange" />
                  <span>Searching customers...</span>
                </div>
              ) : customerOptions.length === 0 ? (
                <div className="px-3 py-4 text-xs text-gray-500 text-center">
                  No matching customer found.
                </div>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {customerOptions.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectCustomer(c)}
                        className="w-full text-left px-3 py-2 hover:bg-orange-100/80 transition cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-sentinel-dark truncate">
                          {formatCustomerLabel(c)}
                        </div>
                        {c.phone_number && (
                          <div className="text-[11px] text-gray-500 font-mono">
                            {c.phone_number}
                          </div>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Summary Badge */}
        <div className="flex items-center gap-3 self-start lg:self-end">
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">
              Unverified Total ({payments.length})
            </div>
            <div className="text-sm font-bold font-mono text-amber-900">
              {formatCurrency(totalUnverifiedAmount)}
            </div>
          </div>
        </div>
      </div>

      {/* Unverified Payments Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loadingPayments ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading unverified payments...</span>
          </div>
        ) : payments.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-gray-500">
              No unverified payments found
              {selectedCustomer && (
                <>
                  {" "}for{" "}
                  <strong className="text-sentinel-dark">
                    {selectedCustomer.customer_name}
                  </strong>
                </>
              )}
              .
            </p>
            {selectedCustomer && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Unverified Payment</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase text-gray-500">
                  <th className="py-3 px-4">Payment Date</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">Bank</th>
                  <th className="py-3 px-4">Reference / UTR ID</th>
                  <th className="py-3 px-4">Remarks</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="py-3 px-4 whitespace-nowrap text-sentinel-dark font-medium">
                      {p.payment_date
                        ? new Date(p.payment_date).toLocaleDateString("en-IN")
                        : "—"}
                    </td>
                    <td className="py-3 px-4 font-semibold text-sentinel-dark">
                      {p.customer_name ||
                        selectedCustomer?.customer_name ||
                        `Customer #${p.customer_id}`}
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
                    <td
                      className="py-3 px-4 text-gray-600 max-w-xs truncate"
                      title={p.remarks || ""}
                    >
                      {p.remarks || "—"}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openMigrateModal(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-[11px] font-semibold transition cursor-pointer"
                        >
                          <ArrowRightLeft className="h-3 w-3" />
                          <span>Migrate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark transition cursor-pointer"
                        >
                          <Pencil className="h-3 w-3 text-sentinel-orange" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePayment(p)}
                          disabled={deletingId === p.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[11px] font-semibold text-red-700 transition disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>{deletingId === p.id ? "..." : "Delete"}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ADD / EDIT UNVERIFIED PAYMENT MODAL */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-sentinel-dark">
                  {editingPayment
                    ? `Edit Unverified Payment #${editingPayment.id}`
                    : "Add Unverified Payment"}
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Customer: {selectedCustomer?.customer_name || editingPayment?.customer_name || `Customer #${editingPayment?.customer_id}`}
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
              {/* Allow reassigning customer when editing */}
              {editingPayment && (
                <div ref={editCustomerRef} className="relative">
                  <label className="block text-xs font-medium text-sentinel-dark">
                    Customer / Department *
                  </label>
                  <div className="mt-1 relative">
                    <Building2 className="h-4 w-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={editCustomerTerm}
                      onFocus={() => setEditCustomerOpen(true)}
                      onChange={(e) => {
                        setEditCustomerTerm(e.target.value);
                        setPaymentForm((prev) => ({ ...prev, customer_id: "" }));
                        setEditCustomerOpen(true);
                      }}
                      placeholder="Search customer..."
                      className="pl-9 pr-8 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                    />
                    {loadingEditCustomers && (
                      <Loader2 className="h-4 w-4 text-sentinel-orange animate-spin absolute right-2.5 top-2.5" />
                    )}
                  </div>
                  {editCustomerOpen && (
                    <div className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                      {editCustomerOptions.length === 0 ? (
                        <div className="px-3 py-3 text-xs text-gray-500 text-center">
                          No matching customer.
                        </div>
                      ) : (
                        <ul className="divide-y divide-gray-100">
                          {editCustomerOptions.map((c) => (
                            <li key={c.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setPaymentForm((prev) => ({
                                    ...prev,
                                    customer_id: String(c.id),
                                  }));
                                  setEditCustomerTerm(formatCustomerLabel(c));
                                  setEditCustomerOpen(false);
                                }}
                                className="w-full text-left px-3 py-2 text-xs hover:bg-orange-100 cursor-pointer"
                              >
                                <div className="font-semibold text-sentinel-dark truncate">
                                  {formatCustomerLabel(c)}
                                </div>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}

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
                      placeholder="e.g. HDFC Bank"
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
                    placeholder="e.g. NEFT123456789"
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
                  placeholder="Optional payment note..."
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

      {/* MIGRATE TO BILL(S) MODAL */}
      {migratingPayment && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-3xl w-full p-6 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4 shrink-0">
              <div>
                <h3 className="text-base font-bold text-sentinel-dark flex items-center gap-2">
                  <ArrowRightLeft className="h-4 w-4 text-sentinel-orange" />
                  <span>Migrate Payment to Bill(s)</span>
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {selectedCustomer?.customer_name || migratingPayment?.customer_name || `Customer #${migratingPayment?.customer_id}`} • Available:{" "}
                  <strong className="font-mono text-sentinel-dark">
                    {formatCurrency(migratingTotal)}
                  </strong>{" "}
                  • Date:{" "}
                  {migratingPayment.payment_date
                    ? new Date(migratingPayment.payment_date).toLocaleDateString("en-IN")
                    : "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={closeMigrateModal}
                disabled={migrating}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {migrateError && (
              <div className="mb-3 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger shrink-0">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{migrateError}</span>
              </div>
            )}

            <div className="overflow-y-auto space-y-4 flex-1 pr-1">
              {/* Bill Number Search */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={billSearchQuery}
                    onChange={(e) => setBillSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        searchCustomerBills(
                          migratingPayment.customer_id || selectedCustomer?.id,
                          billSearchQuery
                        );
                      }
                    }}
                    placeholder="Search customer's bill by bill number (e.g. SB/2025/00126)..."
                    className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:border-sentinel-orange focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    searchCustomerBills(
                      migratingPayment.customer_id || selectedCustomer?.id,
                      billSearchQuery
                    )
                  }
                  disabled={searchingBills}
                  className="px-4 py-2 rounded-lg bg-sentinel-dark text-white text-xs font-semibold hover:bg-gray-800 disabled:opacity-50 cursor-pointer"
                >
                  {searchingBills ? "Searching..." : "Search Bill"}
                </button>
              </div>

              {/* Matching Pending Bills */}
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-gray-50 border-b border-gray-200 text-[11px] font-bold uppercase text-gray-500">
                  Pending / Partially Paid Bills ({billSearchResults.length})
                </div>
                {searchingBills ? (
                  <div className="p-6 flex items-center justify-center gap-2 text-xs text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading bills...</span>
                  </div>
                ) : billSearchResults.length === 0 ? (
                  <div className="p-6 text-center text-xs text-gray-500">
                    No pending bills found for this search.
                  </div>
                ) : (
                  <ul className="divide-y divide-gray-100 max-h-44 overflow-y-auto">
                    {billSearchResults.map((bill) => {
                      const billId = getBillId(bill);
                      const pending = getBillPending(bill);
                      const isAdded = allocations.some(
                        (a) => getBillId(a.bill) === billId
                      );
                      return (
                        <li
                          key={billId}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-gray-50"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="h-3.5 w-3.5 text-sentinel-orange shrink-0" />
                            <span className="font-mono font-semibold text-sentinel-dark">
                              {bill.bill_number}
                            </span>
                            <span className="text-gray-400">•</span>
                            <span className="text-gray-500">
                              {bill.bill_date
                                ? new Date(bill.bill_date).toLocaleDateString("en-IN")
                                : "—"}
                            </span>
                            <span className="text-gray-400">•</span>
                            <span className="font-mono font-semibold text-red-700">
                              Pending: {formatCurrency(pending)}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isAdded}
                            onClick={() => handleAddBillToAllocation(bill)}
                            className="px-2.5 py-1 rounded-lg border border-gray-300 bg-white hover:bg-orange-50 text-[11px] font-semibold text-sentinel-dark disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
                          >
                            {isAdded ? "Added" : "+ Select"}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Selected Bills Allocation List (Supports 1 or Multiple Bills) */}
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-amber-50/70 border-b border-gray-200 flex items-center justify-between text-[11px]">
                  <span className="font-bold uppercase text-amber-900">
                    Selected Bills to Apply ({allocations.length})
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      remainingUnallocated < 0
                        ? "text-red-700"
                        : remainingUnallocated === 0
                        ? "text-green-700"
                        : "text-amber-800"
                    }`}
                  >
                    Remaining: {formatCurrency(remainingUnallocated)}
                  </span>
                </div>

                {allocations.length === 0 ? (
                  <div className="p-5 text-center text-xs text-gray-500">
                    Click <strong>+ Select</strong> on one or more bills above to allocate this payment.
                  </div>
                ) : (
                  <div className="divide-y divide-gray-200">
                    {allocations.map(({ bill, amount }) => {
                      const billId = getBillId(bill);
                      const maxPending = getBillPending(bill);
                      return (
                        <div
                          key={billId}
                          className="p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-mono font-semibold text-sentinel-dark">
                              {bill.bill_number}
                            </div>
                            <div className="text-[11px] text-gray-500">
                              Pending Due: {formatCurrency(maxPending)}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="relative w-36">
                              <IndianRupee className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2" />
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                max={maxPending}
                                value={amount}
                                onChange={(e) =>
                                  handleAllocationAmountChange(billId, e.target.value)
                                }
                                placeholder="Amount"
                                className="pl-7 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs font-mono focus:border-sentinel-orange focus:outline-none"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveAllocation(billId)}
                              className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 pt-4 mt-4 border-t border-gray-200 shrink-0">
              <div className="text-xs text-gray-600">
                Allocating{" "}
                <strong className="font-mono text-sentinel-dark">
                  {formatCurrency(totalAllocated)}
                </strong>{" "}
                of{" "}
                <strong className="font-mono text-sentinel-dark">
                  {formatCurrency(migratingTotal)}
                </strong>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeMigrateModal}
                  disabled={migrating}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmMigrate}
                  disabled={
                    migrating ||
                    allocations.length === 0 ||
                    totalAllocated <= 0 ||
                    remainingUnallocated < 0
                  }
                  className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {migrating ? "Migrating..." : "Confirm Migrate"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
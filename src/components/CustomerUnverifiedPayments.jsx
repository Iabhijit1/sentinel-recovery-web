import React, { useState, useEffect } from "react";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  ArrowRightLeft,
  Calendar,
  IndianRupee,
  Landmark,
  Hash,
  AlertCircle,
  CheckCircle2,
  X,
  Loader2,
  FileText,
} from "lucide-react";
import {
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

const getBillId = (bill) => bill?.bill_id || bill?.id;

const getBillPending = (bill) => {
  if (!bill) return 0;
  if (bill.pending !== undefined && bill.pending !== null) {
    return round2(Number(bill.pending));
  }
  return round2(Math.max(0, Number(bill.amount || 0) - Number(bill.received || 0)));
};

export default function CustomerUnverifiedPayments({ customer, onMigrated }) {
  const todayDate = getTodayLocalDate();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  // Add / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [form, setForm] = useState({
    payment_date: todayDate,
    amount: "",
    payment_mode: "NEFT",
    bank_name: "",
    payment_reference_id: "",
    remarks: "",
  });
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");

  // Migrate Modal
  const [migratingPayment, setMigratingPayment] = useState(null);
  const [billSearchQuery, setBillSearchQuery] = useState("");
  const [billSearchResults, setBillSearchResults] = useState([]);
  const [searchingBills, setSearchingBills] = useState(false);
  const [allocations, setAllocations] = useState([]);
  const [migrating, setMigrating] = useState(false);
  const [migrateError, setMigrateError] = useState("");

  const loadPayments = async () => {
    if (!customer?.id) return;
    setLoading(true);
    setError("");
    try {
      const res = await unverifiedPaymentAPI.listByCustomer(customer.id);
      setPayments(res.data?.payments || []);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load unverified payments."
      );
      setPayments([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPayments();
  }, [customer?.id]);

  // Add / Edit Handlers
  const openAddModal = () => {
    setEditingPayment(null);
    setModalError("");
    setForm({
      payment_date: todayDate,
      amount: "",
      payment_mode: "NEFT",
      bank_name: "",
      payment_reference_id: "",
      remarks: "",
    });
    setShowModal(true);
  };

  const openEditModal = (p) => {
    setEditingPayment(p);
    setModalError("");
    setForm({
      payment_date: toDateInputValue(p.payment_date),
      amount: p.amount !== undefined && p.amount !== null ? String(Number(p.amount)) : "",
      payment_mode: p.payment_mode || "",
      bank_name: p.bank_name || "",
      payment_reference_id: p.payment_reference_id || "",
      remarks: p.remarks || "",
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setModalError("");
    setSuccessMsg("");

    const parsedAmount = parseFloat(form.amount);
    if (!form.payment_date) {
      setModalError("Payment date is required.");
      return;
    }
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setModalError("Amount must be greater than zero.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        payment_date: form.payment_date,
        amount: parsedAmount,
        payment_mode: form.payment_mode.trim() || null,
        bank_name: form.bank_name.trim() || null,
        payment_reference_id: form.payment_reference_id.trim() || null,
        remarks: form.remarks.trim() || null,
      };

      if (editingPayment) {
        const res = await unverifiedPaymentAPI.update(editingPayment.id, {
          customer_id: Number(customer.id),
          ...payload,
        });
        setSuccessMsg(res.data?.message || "Unverified payment updated!");
      } else {
        const res = await unverifiedPaymentAPI.create(customer.id, payload);
        setSuccessMsg(res.data?.message || "Unverified payment added!");
      }

      setShowModal(false);
      setEditingPayment(null);
      await loadPayments();
    } catch (err) {
      setModalError(
        err.response?.data?.message || "Unable to save unverified payment."
      );
    } finally {
      setSaving(false);
    }
  };

  // Delete Handler
  const handleDelete = async (p) => {
    const confirmed = window.confirm(
      `Permanently delete this unverified payment of ${formatCurrency(
        p.amount
      )}?\n\nThis cannot be restored from Recycle Bin.`
    );
    if (!confirmed) return;

    setDeletingId(p.id);
    setError("");
    setSuccessMsg("");
    try {
      const res = await unverifiedPaymentAPI.remove(p.id);
      setSuccessMsg(res.data?.message || "Unverified payment deleted.");
      await loadPayments();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to delete unverified payment."
      );
    } finally {
      setDeletingId(null);
    }
  };

  // Migrate Handlers
  const searchCustomerBills = async (billNumber = "") => {
    if (!customer?.id) return;
    setSearchingBills(true);
    setMigrateError("");
    try {
      const params = { customer_id: customer.id, page: 1, limit: 20 };
      if (billNumber.trim()) params.bill_number = billNumber.trim();
      const res = await billAPI.search(params);
      const list = res.data.bills || res.data.data || [];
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

  const openMigrateModal = (p) => {
    setMigratingPayment(p);
    setBillSearchQuery("");
    setBillSearchResults([]);
    setAllocations([]);
    setMigrateError("");
    searchCustomerBills("");
  };

  const totalAllocated = round2(
    allocations.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0)
  );
  const migratingTotal = round2(Number(migratingPayment?.amount || 0));
  const remainingUnallocated = round2(migratingTotal - totalAllocated);

  const handleAddBill = (bill) => {
    const billId = getBillId(bill);
    if (allocations.some((a) => getBillId(a.bill) === billId)) return;
    const pending = getBillPending(bill);
    const defaultAmt =
      remainingUnallocated > 0
        ? round2(Math.min(pending, remainingUnallocated))
        : "";
    setAllocations((prev) => [
      ...prev,
      { bill, amount: defaultAmt === "" ? "" : String(defaultAmt) },
    ]);
    setMigrateError("");
  };

  const handleConfirmMigrate = async (e) => {
    e.preventDefault();
    if (!migratingPayment || allocations.length === 0) return;

    for (const item of allocations) {
      const amt = parseFloat(item.amount);
      const maxPending = getBillPending(item.bill);
      if (Number.isNaN(amt) || amt <= 0) {
        setMigrateError(`Enter a valid amount for bill ${item.bill.bill_number}.`);
        return;
      }
      if (round2(amt) > maxPending) {
        setMigrateError(
          `Amount for ${item.bill.bill_number} cannot exceed pending (${formatCurrency(
            maxPending
          )}).`
        );
        return;
      }
    }

    if (totalAllocated > migratingTotal) {
      setMigrateError("Total allocated exceeds the unverified payment amount.");
      return;
    }

    setMigrating(true);
    setMigrateError("");
    try {
      for (const item of allocations) {
        const billId = getBillId(item.bill);
        const payload = {
          payment_date: toDateInputValue(migratingPayment.payment_date),
          amount: round2(parseFloat(item.amount)),
        };
        if (migratingPayment.payment_mode) payload.payment_mode = migratingPayment.payment_mode;
        if (migratingPayment.bank_name) payload.bank_name = migratingPayment.bank_name;
        if (migratingPayment.payment_reference_id) {
          payload.payment_reference_id = migratingPayment.payment_reference_id;
        }
        if (migratingPayment.remarks) payload.remarks = migratingPayment.remarks;
        await paymentAPI.add(billId, payload);
      }

      const leftover = round2(migratingTotal - totalAllocated);
      if (leftover <= 0) {
        await unverifiedPaymentAPI.remove(migratingPayment.id);
        setSuccessMsg(
          `Migrated ${formatCurrency(totalAllocated)} across ${allocations.length} bill${
            allocations.length > 1 ? "s" : ""
          }.`
        );
      } else {
        await unverifiedPaymentAPI.update(migratingPayment.id, { amount: leftover });
        setSuccessMsg(
          `Migrated ${formatCurrency(totalAllocated)}. Remaining ${formatCurrency(
            leftover
          )} kept in Unverified Payments.`
        );
      }

      setMigratingPayment(null);
      setAllocations([]);
      await loadPayments();
      if (onMigrated) await onMigrated();
    } catch (err) {
      setMigrateError(err.response?.data?.message || "Migration failed.");
      await loadPayments();
    } finally {
      setMigrating(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600">
          Unverified Payments ({payments.length})
        </h2>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold transition self-start sm:self-auto cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Unverified Payment</span>
        </button>
      </div>

      {/* Feedback */}
      {successMsg && (
        <div className="mx-4 mt-3 p-2.5 rounded-lg bg-green-50 border border-green-300 flex items-center justify-between text-xs text-green-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg("")} className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="mx-4 mt-3 p-2.5 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="p-6 text-center text-xs text-gray-500">
          Loading unverified payments...
        </div>
      ) : payments.length === 0 ? (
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
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {payments.map((p) => (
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
                  <td className="py-3 px-4 text-gray-600">{p.bank_name || "—"}</td>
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
                        onClick={() => handleDelete(p)}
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

      {/* ADD / EDIT MODAL */}
      {showModal && (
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
                  Customer: {customer?.customer_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setShowModal(false)}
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

            <form onSubmit={handleSave} className="space-y-4">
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
                      value={form.payment_date}
                      onChange={(e) =>
                        setForm({ ...form, payment_date: e.target.value })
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
                      value={form.amount}
                      onChange={(e) => setForm({ ...form, amount: e.target.value })}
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
                    value={form.payment_mode}
                    onChange={(e) =>
                      setForm({ ...form, payment_mode: e.target.value })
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
                      value={form.bank_name}
                      onChange={(e) =>
                        setForm({ ...form, bank_name: e.target.value })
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
                    value={form.payment_reference_id}
                    onChange={(e) =>
                      setForm({ ...form, payment_reference_id: e.target.value })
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
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  placeholder="Optional payment note..."
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => !saving && setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {saving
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

      {/* MIGRATE MODAL */}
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
                  {customer?.customer_name} • Available:{" "}
                  <strong className="font-mono text-sentinel-dark">
                    {formatCurrency(migratingTotal)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => !migrating && setMigratingPayment(null)}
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
                        searchCustomerBills(billSearchQuery);
                      }
                    }}
                    placeholder="Search bill by bill number..."
                    className="pl-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:border-sentinel-orange focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => searchCustomerBills(billSearchQuery)}
                  disabled={searchingBills}
                  className="px-4 py-2 rounded-lg bg-sentinel-dark text-white text-xs font-semibold hover:bg-gray-800 disabled:opacity-50 cursor-pointer"
                >
                  {searchingBills ? "Searching..." : "Search Bill"}
                </button>
              </div>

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
                    No pending bills found.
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
                            <span className="font-mono font-semibold text-red-700">
                              Pending: {formatCurrency(pending)}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isAdded}
                            onClick={() => handleAddBill(bill)}
                            className="px-2.5 py-1 rounded-lg border border-gray-300 bg-white hover:bg-orange-50 text-[11px] font-semibold text-sentinel-dark disabled:opacity-40 cursor-pointer shrink-0"
                          >
                            {isAdded ? "Added" : "+ Select"}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-amber-50/70 border-b border-gray-200 flex items-center justify-between text-[11px]">
                  <span className="font-bold uppercase text-amber-900">
                    Selected Bills ({allocations.length})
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
                    Click <strong>+ Select</strong> on one or more bills above.
                  </div>
                ) : (
                  <div className="divide-y divide-gray-200">
                    {allocations.map(({ bill, amount }) => {
                      const billId = getBillId(bill);
                      const maxPending = getBillPending(bill);
                      return (
                        <div
                          key={billId}
                          className="p-3 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-mono font-semibold text-sentinel-dark">
                              {bill.bill_number}
                            </div>
                            <div className="text-[11px] text-gray-500">
                              Pending: {formatCurrency(maxPending)}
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
                                  setAllocations((prev) =>
                                    prev.map((a) =>
                                      getBillId(a.bill) === billId
                                        ? { ...a, amount: e.target.value }
                                        : a
                                    )
                                  )
                                }
                                className="pl-7 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs font-mono focus:border-sentinel-orange focus:outline-none"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setAllocations((prev) =>
                                  prev.filter((a) => getBillId(a.bill) !== billId)
                                )
                              }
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
                  onClick={() => !migrating && setMigratingPayment(null)}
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

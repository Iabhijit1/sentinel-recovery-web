import React, { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  FileText,
  ArrowRight,
  IndianRupee,
  CheckCircle2,
  Clock,
  TrendingUp,
  AlertCircle,
} from "lucide-react";
import { customerAPI, billAPI } from "../services/api";

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [customerCount, setCustomerCount] = useState(0);
  const [recentBills, setRecentBills] = useState([]);
  const [metrics, setMetrics] = useState({
    total_bills: 0,
    total_amount: 0,
    total_received: 0,
    total_pending: 0,
    paid_count: 0,
    partial_count: 0,
    pending_count: 0,
  });

  const hasFetched = useRef(false);

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;

    const loadDashboardData = async () => {
      setLoading(true);
      setError("");

      try {
        const [custRes, billRes] = await Promise.all([
          customerAPI.search({ page: 1, limit: 1 }),
          billAPI.search({ page: 1, limit: 100 }),
        ]);

        const totalCustomers =
          custRes.data.pagination?.total ??
          (custRes.data.customers || []).length;
        setCustomerCount(totalCustomers);

        const bills = billRes.data.bills || billRes.data.data || [];
        const summary = billRes.data.summary;

        // Calculate fallback totals from bills list in case backend summary is omitted
        let calcAmount = 0;
        let calcReceived = 0;
        let calcPending = 0;
        let paidCount = 0;
        let partialCount = 0;
        let pendingCount = 0;

        bills.forEach((b) => {
          const amt = Number(b.amount || 0);
          const rec = Number(b.received || 0);
          const pend = Math.max(0, amt - rec);

          calcAmount += amt;
          calcReceived += rec;
          calcPending += pend;

          const status = (b.status || "").toLowerCase();
          if (status === "paid" || (amt > 0 && rec >= amt)) {
            paidCount += 1;
          } else if (status === "partial" || (rec > 0 && rec < amt)) {
            partialCount += 1;
          } else {
            pendingCount += 1;
          }
        });

        setMetrics({
          total_bills:
            summary?.total_bills ??
            billRes.data.pagination?.total ??
            bills.length,
          total_amount: Number(summary?.total_amount ?? calcAmount),
          total_received: Number(summary?.total_received ?? calcReceived),
          total_pending: Number(summary?.total_pending ?? calcPending),
          paid_count: paidCount,
          partial_count: partialCount,
          pending_count: pendingCount,
        });

        // Show top 6 most recent or unpaid bills
        setRecentBills(bills.slice(0, 6));
      } catch (err) {
        setError(
          err.response?.data?.message ||
            "Unable to load live dashboard metrics."
        );
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
  }, []);

  const formatCurrency = (val) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(Number(val || 0));

  const recoveryRate =
    metrics.total_amount > 0
      ? Math.min(
          100,
          Math.round((metrics.total_received / metrics.total_amount) * 100)
        )
      : 0;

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
    if (status === "partial" || (received > 0 && received < amount)) {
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-sentinel-dark">
            Recovery Dashboard
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Live overview of advertising receivables, collections, and active accounts
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>Total Billed</span>
            <IndianRupee className="h-4 w-4 text-sentinel-dark" />
          </div>
          <div className="mt-2 text-2xl font-bold text-sentinel-dark">
            {loading ? "—" : formatCurrency(metrics.total_amount)}
          </div>
          <div className="mt-1 text-[11px] text-gray-400">
            Across {metrics.total_bills} invoice(s)
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>Received Amount</span>
            <CheckCircle2 className="h-4 w-4 text-green-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-green-700">
            {loading ? "—" : formatCurrency(metrics.total_received)}
          </div>
          <div className="mt-1 text-[11px] text-gray-400">
            {metrics.paid_count} paid • {metrics.partial_count} partial
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>Pending Receivables</span>
            <Clock className="h-4 w-4 text-sentinel-danger" />
          </div>
          <div className="mt-2 text-2xl font-bold text-sentinel-danger">
            {loading ? "—" : formatCurrency(metrics.total_pending)}
          </div>
          <div className="mt-1 text-[11px] text-gray-400">
            {metrics.pending_count + metrics.partial_count} open bill(s)
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>Registered Clients</span>
            <Users className="h-4 w-4 text-sentinel-orange" />
          </div>
          <div className="mt-2 text-2xl font-bold text-sentinel-dark">
            {loading ? "—" : customerCount}
          </div>
          <div className="mt-1 text-[11px] text-gray-400">
            Active departments & agencies
          </div>
        </div>
      </div>

      {/* Collection Progress Bar */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-sentinel-dark">
            <TrendingUp className="h-4 w-4 text-sentinel-orange" />
            <span>Overall Recovery Progress</span>
          </div>
          <span className="text-xs font-bold text-sentinel-dark">
            {recoveryRate}% Collected
          </span>
        </div>
        <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-green-600 rounded-full transition-all duration-500"
            style={{ width: `${recoveryRate}%` }}
          />
        </div>
      </div>

      {/* Quick Navigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          to="/customers"
          className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm hover:border-sentinel-orange flex items-center justify-between transition"
        >
          <div className="flex items-center gap-3">
            <Users className="h-6 w-6 text-sentinel-orange" />
            <div>
              <div className="font-bold text-sm text-sentinel-dark">
                Manage Customers
              </div>
              <div className="text-xs text-gray-500">
                Add new clients, search accounts, or inspect S3 files
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-gray-400" />
        </Link>

        <Link
          to="/bills"
          className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm hover:border-sentinel-orange flex items-center justify-between transition"
        >
          <div className="flex items-center gap-3">
            <FileText className="h-6 w-6 text-sentinel-orange" />
            <div>
              <div className="font-bold text-sm text-sentinel-dark">
                Bills & S3 Documents
              </div>
              <div className="text-xs text-gray-500">
                Create bills, upload invoices, and view signed PDFs
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-gray-400" />
        </Link>
      </div>

      {/* Recent Invoices Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-sentinel-dark">
            Recent Advertising Bills
          </h2>
          <Link
            to="/bills"
            className="text-xs font-semibold text-sentinel-orange hover:underline"
          >
            View All Bills →
          </Link>
        </div>

        {loading ? (
          <div className="p-6 text-center text-xs text-gray-500">
            Loading recent bills...
          </div>
        ) : recentBills.length === 0 ? (
          <div className="p-6 text-center text-xs text-gray-500">
            No bills recorded yet. Go to <strong>Bills & S3 Documents</strong> to create your first invoice.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase text-gray-500">
                  <th className="py-3 px-4">Bill No.</th>
                  <th className="py-3 px-4">Customer / Dept</th>
                  <th className="py-3 px-4">Bill Date</th>
                  <th className="py-3 px-4 text-right">Billed</th>
                  <th className="py-3 px-4 text-right">Pending Due</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {recentBills.map((bill) => {
                  const rowId = bill.bill_id || bill.id;
                  const pending = Math.max(
                    0,
                    Number(bill.amount || 0) - Number(bill.received || 0)
                  );
                  return (
                    <tr key={rowId} className="hover:bg-gray-50">
                      <td className="py-3 px-4 font-mono font-semibold text-sentinel-dark">
                        {bill.bill_number}
                      </td>
                      <td className="py-3 px-4 font-medium text-sentinel-dark">
                        {bill.customer_name || `Customer #${bill.customer_id}`}
                      </td>
                      <td className="py-3 px-4 text-gray-600">
                        {bill.bill_date
                          ? new Date(bill.bill_date).toLocaleDateString("en-IN")
                          : "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        {formatCurrency(bill.amount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-red-700">
                        {formatCurrency(pending)}
                      </td>
                      <td className="py-3 px-4">{getStatusBadge(bill)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

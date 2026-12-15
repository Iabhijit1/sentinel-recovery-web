import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Users, FileText, ArrowRight } from "lucide-react";
import { customerAPI, billAPI } from "../services/api";

export default function Dashboard() {
  const [customerCount, setCustomerCount] = useState(0);
  const [billSummary, setBillSummary] = useState({
    total_bills: 0,
    total_amount: 0,
    total_received: 0,
    total_pending: 0,
  });

  useEffect(() => {
    customerAPI
      .search({ page: 1, limit: 1 })
      .then((res) => setCustomerCount(res.data.pagination?.total || 0))
      .catch(() => {});

    billAPI
      .search({ page: 1, limit: 20 })
      .then((res) => {
        if (res.data.summary) setBillSummary(res.data.summary);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-sentinel-dark">Recovery Dashboard</h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="text-xs text-gray-500">Registered Customers</div>
          <div className="mt-2 text-2xl font-bold">{customerCount}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="text-xs text-gray-500">Total Bills</div>
          <div className="mt-2 text-2xl font-bold">{billSummary.total_bills}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="text-xs text-gray-500">Received Amount</div>
          <div className="mt-2 text-2xl font-bold text-green-700">
            ₹{Number(billSummary.total_received || 0).toLocaleString("en-IN")}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="text-xs text-gray-500">Pending Receivables</div>
          <div className="mt-2 text-2xl font-bold text-sentinel-danger">
            ₹{Number(billSummary.total_pending || 0).toLocaleString("en-IN")}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          to="/customers"
          className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm hover:border-sentinel-orange flex items-center justify-between transition"
        >
          <div className="flex items-center gap-3">
            <Users className="h-6 w-6 text-sentinel-orange" />
            <div>
              <div className="font-bold text-sm">Manage Customers</div>
              <div className="text-xs text-gray-500">
                Add new clients or search accounts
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
              <div className="font-bold text-sm">Bills & S3 Documents</div>
              <div className="text-xs text-gray-500">
                Create bills, upload invoices, and view signed PDFs
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-gray-400" />
        </Link>
      </div>
    </div>
  );
}

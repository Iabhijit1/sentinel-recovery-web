import React, { useState, useEffect, useRef } from "react";
import {
  Trash2,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Loader2,
  X,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
} from "lucide-react";
import { adminRecordAPI, documentAPI } from "../services/api";

const ENTITY_OPTIONS = [
  { value: "", label: "All Deleted Records" },
  { value: "bill", label: "Bills" },
  { value: "payment", label: "Payments" },
  { value: "visit", label: "Visits" },
  { value: "document", label: "Documents" },
  { value: "visit-document", label: "Visit Documents" },
];

const formatGroupTitle = (type) => {
  if (!type) return "Deleted Records";
  const label = type.replace(/[-_]/g, " ");
  return `Deleted ${label}s`;
};

export default function DeletedRecords() {
  const [groups, setGroups] = useState([]);
  const [entityFilter, setEntityFilter] = useState("");
  const [billNoQuery, setBillNoQuery] = useState("");
  const [activeBillNo, setActiveBillNo] = useState("");
  const [loading, setLoading] = useState(true);
  const [restoringKey, setRestoringKey] = useState(null);
  const [openingS3Key, setOpeningS3Key] = useState(null);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const hasFetched = useRef(false);

  const fetchDeleted = async (
    type = entityFilter,
    page = 1,
    billNo = activeBillNo
  ) => {
    setLoading(true);
    setError("");

    try {
      const trimmedBillNo = (billNo || "").trim();
      let res;

      if (trimmedBillNo) {
        const params = { billNo: trimmedBillNo, page, limit: 20 };
        if (type) params.entity_type = type;
        res = await adminRecordAPI.getDeletedByBill(params);
      } else {
        const params = { page, limit: 20 };
        if (type) params.entity_type = type;
        res = await adminRecordAPI.getDeleted(params);
      }

      let results = res.data.results || [];
      if (trimmedBillNo && type) {
        results = results.filter((g) => g.entity_type === type);
      }
      setGroups(results);

      const apiPag = res.data.pagination || {};
      const total = Number(apiPag.total ?? 0);
      const currentPage = Number(apiPag.page ?? page);
      const totalPages = Number(
        apiPag.total_pages ?? apiPag.totalPages ?? Math.max(1, Math.ceil(total / 20))
      );
      setPagination({ page: currentPage, limit: 20, total, totalPages });
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load deleted records."
      );
      setGroups([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;
    fetchDeleted("", 1, "");
  }, []);

  const handleFilterChange = (newType) => {
    setEntityFilter(newType);
    fetchDeleted(newType, 1, activeBillNo);
  };

  const handleBillSearch = (e) => {
    e.preventDefault();
    const trimmed = billNoQuery.trim();
    setActiveBillNo(trimmed);
    fetchDeleted(entityFilter, 1, trimmed);
  };

  const handleResetBillSearch = () => {
    setBillNoQuery("");
    setActiveBillNo("");
    fetchDeleted(entityFilter, 1, "");
  };

  const handleRestore = async (entityType, record) => {
    const id = record.id || record.bill_id || record.document_id;
    const key = `${entityType}-${id}`;
    setRestoringKey(key);
    setError("");
    setSuccessMsg("");

    try {
      const res = await adminRecordAPI.restore(entityType, id);
      setSuccessMsg(
        res.data?.message || `${entityType} #${id} restored successfully!`
      );
      await fetchDeleted(entityFilter, pagination.page, activeBillNo);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          `Unable to restore ${entityType} #${id}.`
      );
    } finally {
      setRestoringKey(null);
    }
  };

  const handleViewDeletedDocument = async (s3Key) => {
    if (!s3Key) return;
    setError("");
    setOpeningS3Key(s3Key);
    try {
      const res = await documentAPI.getSignedUrlByS3Key(s3Key);
      const url = res.data?.url || res.data?.signedUrl || res.data?.data?.url;
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        setError("Signed S3 URL was not returned by the server.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Could not open deleted document from AWS S3."
      );
    } finally {
      setOpeningS3Key(null);
    }
  };

  const formatCurrency = (val) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(Number(val || 0));

  const billNumberById = {};
  groups
    .filter((g) => g.entity_type === "bill")
    .forEach((g) => {
      (g.records || []).forEach((b) => {
        const bId = b.bill_id ?? b.id;
        if (bId !== undefined && bId !== null && b.bill_number) {
          billNumberById[String(bId)] = b.bill_number;
        }
      });
    });

  const getBillLabel = (rec) => {
    const billNumber =
      rec.bill_number ||
      rec.bill?.bill_number ||
      billNumberById[String(rec.bill_id ?? "")];
    if (billNumber) return `Bill No. ${billNumber}`;
    return rec.bill_id != null ? `Bill #${rec.bill_id}` : "Bill —";
  };

  const renderRecordSummary = (type, rec) => {
    if (type === "bill") {
      return (
        <div className="space-y-0.5">
          <div className="font-mono font-semibold text-sentinel-dark">
            {rec.bill_number || `Bill #${rec.id}`}
          </div>
          <div className="text-[11px] text-gray-500">
            Amount: {formatCurrency(rec.amount)} • Date:{" "}
            {rec.bill_date
              ? new Date(rec.bill_date).toLocaleDateString("en-IN")
              : "—"}
          </div>
        </div>
      );
    }
    if (type === "payment") {
      return (
        <div className="space-y-0.5">
          <div className="font-mono font-semibold text-green-700">
            {formatCurrency(rec.amount)}{" "}
            <span className="text-gray-500 font-normal">
              ({rec.payment_mode || "Payment"})
            </span>
          </div>
          <div className="text-[11px] text-gray-500">
            <span className="font-mono">{getBillLabel(rec)}</span> • Ref:{" "}
            {rec.payment_reference_id || "—"} • Date:{" "}
            {rec.payment_date
              ? new Date(rec.payment_date).toLocaleDateString("en-IN")
              : "—"}
          </div>
        </div>
      );
    }
    if (type === "visit") {
      return (
        <div className="space-y-0.5">
          <div className="font-semibold text-sentinel-dark">
            {rec.visitor_person_name || `Visit #${rec.id}`}
          </div>
          <div className="text-[11px] text-gray-500">
            <span className="font-mono">{getBillLabel(rec)}</span> • Date:{" "}
            {rec.visit_date
              ? new Date(rec.visit_date).toLocaleDateString("en-IN")
              : "—"}
            {rec.remarks ? ` • ${rec.remarks}` : ""}
          </div>
        </div>
      );
    }
    if (type === "visit-document" || type === "visit_document") {
      return (
        <div className="space-y-0.5">
          <div className="font-semibold text-sentinel-dark">
            {rec.document_name ||
              rec.original_file_name ||
              `Visit Document #${rec.id}`}
          </div>
          <div className="text-[11px] text-gray-500">
            <span className="font-mono">{getBillLabel(rec)}</span>
            {rec.visit_id != null ? ` • Visit #${rec.visit_id}` : ""} • Date:{" "}
            {rec.document_date
              ? new Date(rec.document_date).toLocaleDateString("en-IN")
              : "—"}
          </div>
        </div>
      );
    }
    return (
      <div className="space-y-0.5">
        <div className="font-semibold text-sentinel-dark">
          {rec.document_name || rec.original_file_name || `Document #${rec.id}`}
        </div>
        <div className="text-[11px] text-gray-500">
          <span className="font-mono">{getBillLabel(rec)}</span> • Date:{" "}
          {rec.document_date
            ? new Date(rec.document_date).toLocaleDateString("en-IN")
            : "—"}
        </div>
      </div>
    );
  };

  const nonEmptyGroups = groups.filter((g) => (g.records || []).length > 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-sentinel-dark flex items-center gap-2">
            <Trash2 className="h-5 w-5 text-sentinel-orange" />
            <span>Recycle Bin (Deleted Records)</span>
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Soft-deleted records remain safely stored in MySQL and AWS S3 and can be
            restored anytime.
          </p>
        </div>

        <select
          value={entityFilter}
          onChange={(e) => handleFilterChange(e.target.value)}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-sentinel-dark focus:border-sentinel-orange focus:outline-none self-start sm:self-auto"
        >
          {ENTITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Filter by Bill Number */}
      <form
        onSubmit={handleBillSearch}
        className="flex flex-wrap items-center gap-2"
      >
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-gray-400 absolute left-3 top-3" />
          <input
            type="text"
            value={billNoQuery}
            onChange={(e) => setBillNoQuery(e.target.value)}
            placeholder="Filter deleted records by Bill No. (e.g. BILL-2026-005)"
            className="pl-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-sentinel-dark text-white text-sm font-medium hover:bg-gray-800 cursor-pointer"
        >
          Search Bill
        </button>
        {(billNoQuery || activeBillNo) && (
          <button
            type="button"
            onClick={handleResetBillSearch}
            className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm text-gray-600 hover:bg-gray-50 cursor-pointer"
          >
            Reset
          </button>
        )}
      </form>

      {activeBillNo && (
        <div className="text-xs text-gray-600">
          Showing deleted records for Bill No:{" "}
          <strong className="font-mono text-sentinel-dark">{activeBillNo}</strong>
        </div>
      )}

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

      {error && (
        <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 flex items-center justify-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin text-sentinel-orange" />
          <span>Loading deleted records...</span>
        </div>
      ) : nonEmptyGroups.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-500">
          {activeBillNo
            ? `No deleted records found for Bill No. "${activeBillNo}".`
            : "Recycle Bin is empty."}
        </div>
      ) : (
        <div className="space-y-5">
          {nonEmptyGroups.map((group) => (
            <div
              key={group.entity_type}
              className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden"
            >
              <div className="px-5 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                  {formatGroupTitle(group.entity_type)} ({group.total ?? group.records.length})
                </h2>
              </div>

              <div className="divide-y divide-gray-200">
                {group.records.map((rec) => {
                  const id = rec.id || rec.bill_id || rec.document_id;
                  const key = `${group.entity_type}-${id}`;
                  const isRestoring = restoringKey === key;

                  return (
                    <div
                      key={key}
                      className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-gray-50"
                    >
                      <div className="flex items-start gap-3">
                        <span className="px-2 py-0.5 rounded bg-gray-100 font-mono text-[11px] font-semibold text-gray-600">
                          #{id}
                        </span>
                        {renderRecordSummary(group.entity_type, rec)}
                      </div>

                      <div className="flex items-center gap-2 self-start sm:self-auto">
                        {(group.entity_type === "document" ||
                          group.entity_type === "visit-document" ||
                          group.entity_type === "visit_document") &&
                          rec.s3_key && (
                          <button
                            type="button"
                            onClick={() => handleViewDeletedDocument(rec.s3_key)}
                            disabled={openingS3Key === rec.s3_key}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sentinel-dark hover:bg-gray-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            <span>
                              {openingS3Key === rec.s3_key ? "Opening..." : "View File"}
                            </span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRestore(group.entity_type, rec)}
                          disabled={isRestoring}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>{isRestoring ? "Restoring..." : "Restore"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  fetchDeleted(entityFilter, pagination.page - 1, activeBillNo)
                }
                disabled={pagination.page <= 1}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 font-semibold text-sentinel-dark disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>
              <span className="px-2 font-medium text-sentinel-dark">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                onClick={() =>
                  fetchDeleted(entityFilter, pagination.page + 1, activeBillNo)
                }
                disabled={pagination.page >= pagination.totalPages}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 font-semibold text-sentinel-dark disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
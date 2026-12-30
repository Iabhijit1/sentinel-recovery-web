import React, { useState, useEffect, useRef } from "react";
import {
  History,
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Eye,
  X,
  ExternalLink,
  FileText,
} from "lucide-react";
import { activityLogAPI, documentAPI } from "../services/api";

const ENTITY_TYPES = [
  "customer",
  "bill",
  "payment",
  "visit",
  "document",
  "visit-document",
  "user",
];

const formatEntityTypeLabel = (type) => {
  if (!type) return "Record";
  return type
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
};
const ACTIONS = ["UPDATE", "RECOVER", "DELETE", "CREATE"];
const PAGE_LIMIT_OPTIONS = [10, 20, 50, 100];

const CURRENCY_FIELDS = new Set(["amount", "received", "pending"]);
const DATE_ONLY_FIELDS = new Set([
  "bill_date",
  "payment_date",
  "visit_date",
  "document_date",
]);
const DATETIME_FIELDS = new Set(["created_at", "updated_at", "changed_at"]);
const HIDDEN_FIELDS = new Set(["s3_key", "id"]);

const formatLabel = (key) =>
  key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bId\b/g, "ID")
    .replace(/\bS3\b/g, "S3");

const formatFileSize = (bytes) => {
  const num = Number(bytes);
  if (Number.isNaN(num)) return String(bytes);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
};

const formatValue = (key, val) => {
  if (val === null || val === undefined || val === "") return "—";
  if (key === "file_size") return formatFileSize(val);

  if (CURRENCY_FIELDS.has(key) && !Number.isNaN(Number(val))) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(Number(val));
  }

  if (DATE_ONLY_FIELDS.has(key)) {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return d.toLocaleDateString("en-IN");
  }

  if (DATETIME_FIELDS.has(key)) {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return d.toLocaleString("en-IN");
  }

  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
};

const parseJsonObject = (raw) => {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
};

const getBillNumber = (log, billNumberById = {}) => {
  if (!log) return "";
  const newObj = parseJsonObject(log.new_data);
  const oldObj = parseJsonObject(log.old_data);
  const linkedBillId =
    (log.entity_type || "").toLowerCase() === "bill"
      ? log.entity_id
      : log.bill_id ?? newObj.bill_id ?? oldObj.bill_id;

  return (
    log.bill_number ||
    log.bill?.bill_number ||
    log.bill_no ||
    newObj.bill_number ||
    oldObj.bill_number ||
    (linkedBillId != null ? billNumberById[String(linkedBillId)] : "") ||
    ""
  );
};

const getRecordDisplay = (log, billNumberById = {}) => {
  if (!log) return { primary: "—", secondary: "" };
  const type = (log.entity_type || "").toLowerCase();
  const label = formatEntityTypeLabel(type);
  const billNumber = getBillNumber(log, billNumberById);

  if (
    type === "bill" ||
    type === "payment" ||
    type === "visit" ||
    type === "document" ||
    type === "visit-document" ||
    type === "visit_document"
  ) {
    return {
      primary: label,
      secondary: billNumber ? `Bill No. ${billNumber}` : "",
    };
  }

  if (type === "customer" || type === "user") {
    return {
      primary: label,
      secondary: "",
    };
  }

  return {
    primary: label,
    secondary: billNumber ? `Bill No. ${billNumber}` : "",
  };
};

const getTodayLocalDate = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function ActivityLogs() {
  const todayDate = getTodayLocalDate();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    totalPages: 1,
  });
  const [pageLimit, setPageLimit] = useState(20);

  // Filters
  const [entityType, setEntityType] = useState("");
  const [entityId, setEntityId] = useState("");
  const [action, setAction] = useState("");
  const [changedBy, setChangedBy] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Before/After Modal
  const [selectedLog, setSelectedLog] = useState(null);
  const [openingS3Key, setOpeningS3Key] = useState(null);
  const [modalFileError, setModalFileError] = useState("");

  const hasFetched = useRef(false);

  const hasActiveFilters = Boolean(
    entityType || entityId.trim() || action || changedBy.trim() || dateFrom || dateTo
  );

  const fetchLogs = async (
    page = 1,
    limit = pageLimit,
    overrideFilters = null
  ) => {
    const f = overrideFilters || {
      entity_type: entityType,
      entity_id: entityId.trim(),
      action,
      changed_by: changedBy.trim(),
      date_from: dateFrom,
      date_to: dateTo,
    };

    if (f.date_from && f.date_to && f.date_from > f.date_to) {
      setError("From Date cannot be later than To Date.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const params = { page, limit };
      if (f.entity_type) params.entity_type = f.entity_type;
      if (f.entity_id) params.entity_id = f.entity_id;
      if (f.action) params.action = f.action;
      if (f.changed_by) params.changed_by = f.changed_by;
      if (f.date_from) params.date_from = f.date_from;
      if (f.date_to) params.date_to = f.date_to;


      const res = await activityLogAPI.getAll(params);
      const list = res.data.history || res.data.logs || [];
      setLogs(list);

      const apiPag = res.data.pagination || {};
      const total = Number(apiPag.total ?? list.length);
      const currentPage = Number(apiPag.page ?? page);
      const totalPages = Number(
        apiPag.total_pages ??
          apiPag.totalPages ??
          Math.max(1, Math.ceil(total / limit))
      );
      setPagination({ total, page: currentPage, totalPages });
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load activity logs."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;
    fetchLogs(1, 20);
  }, []);

  const handleApplyFilters = (e) => {
    e.preventDefault();
    fetchLogs(1, pageLimit);
  };

  const handleResetFilters = () => {
    setEntityType("");
    setEntityId("");
    setAction("");
    setChangedBy("");
    setDateFrom("");
    setDateTo("");
    setError("");
    fetchLogs(1, pageLimit, {
      entity_type: "",
      entity_id: "",
      action: "",
      changed_by: "",
      date_from: "",
      date_to: "",
    });
  };

  const handleLimitChange = (e) => {
    const newLimit = Number(e.target.value);
    setPageLimit(newLimit);
    fetchLogs(1, newLimit);
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > pagination.totalPages || loading) return;
    fetchLogs(newPage, pageLimit);
  };

  const handleOpenByS3Key = async (s3Key) => {
    if (!s3Key) return;
    setModalFileError("");
    setOpeningS3Key(s3Key);
    try {
      const res = await documentAPI.getSignedUrlByS3Key(s3Key);
      const url = res.data?.url || res.data?.signedUrl || res.data?.data?.url;
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        setModalFileError("Signed S3 URL was not returned by the server.");
      }
    } catch (err) {
      setModalFileError(
        err.response?.data?.message || "Could not open file from AWS S3."
      );
    } finally {
      setOpeningS3Key(null);
    }
  };

  const getActionBadge = (act) => {
    const upper = (act || "").toUpperCase();
    if (upper === "DELETE") {
      return (
        <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[11px] font-semibold">
          DELETE
        </span>
      );
    }
    if (upper === "RECOVER") {
      return (
        <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 text-[11px] font-semibold">
          RECOVER
        </span>
      );
    }
    if (upper === "CREATE") {
      return (
        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[11px] font-semibold">
          CREATE
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
        {upper || "UPDATE"}
      </span>
    );
  };

  const billNumberById = {};
  logs.forEach((l) => {
    if ((l.entity_type || "").toLowerCase() !== "bill") return;
    const newObj = parseJsonObject(l.new_data);
    const oldObj = parseJsonObject(l.old_data);
    const bn =
      l.bill_number ||
      l.bill?.bill_number ||
      l.bill_no ||
      newObj.bill_number ||
      oldObj.bill_number;
    if (l.entity_id != null && bn) {
      billNumberById[String(l.entity_id)] = bn;
    }
  });

  const formatDataPreview = (data, hasExternalBillNumber = false) => {
    if (!data) return "—";
    const obj = parseJsonObject(data);
    if (typeof data === "string" && Object.keys(obj).length === 0) return data;
    const hideBillId = hasExternalBillNumber || "bill_number" in obj;
    const entries = Object.entries(obj).filter(
      ([k]) => !HIDDEN_FIELDS.has(k) && !(k === "bill_id" && hideBillId)
    );
    if (entries.length === 0) return "—";
    return entries
      .slice(0, 2)
      .map(([k, v]) => `${k}: ${v ?? "null"}`)
      .join(", ");
  };

  const renderDiffTable = (oldData, newData, hasExternalBillNumber = false) => {
    const oldObj = parseJsonObject(oldData);
    const newObj = parseJsonObject(newData);

    const oldS3 = oldObj.s3_key;
    const newS3 = newObj.s3_key;

    const allRawKeys = Array.from(
      new Set([...Object.keys(oldObj), ...Object.keys(newObj)])
    );
    const hideBillId =
      hasExternalBillNumber || allRawKeys.includes("bill_number");
    const allKeys = allRawKeys.filter(
      (k) => !HIDDEN_FIELDS.has(k) && !(k === "bill_id" && hideBillId)
    );

    const sortedKeys = [...allKeys].sort((a, b) => {
      const aChanged =
        JSON.stringify(oldObj[a] ?? null) !== JSON.stringify(newObj[a] ?? null);
      const bChanged =
        JSON.stringify(oldObj[b] ?? null) !== JSON.stringify(newObj[b] ?? null);
      if (aChanged === bChanged) return 0;
      return aChanged ? -1 : 1;
    });

    if (allKeys.length === 0 && !oldS3 && !newS3) {
      return (
        <div className="py-6 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-lg bg-gray-50">
          No field data recorded.
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {(oldS3 || newS3) && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-gray-200 bg-gray-50">
            <div className="flex items-center gap-2 text-xs font-semibold text-sentinel-dark">
              <FileText className="h-4 w-4 text-sentinel-orange" />
              <span>Attached S3 Document</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {oldS3 && (
                <button
                  type="button"
                  onClick={() => handleOpenByS3Key(oldS3)}
                  disabled={openingS3Key === oldS3}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <span>
                    {openingS3Key === oldS3 ? "Opening..." : "View Old File"}
                  </span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              )}
              {newS3 && (
                <button
                  type="button"
                  onClick={() => handleOpenByS3Key(newS3)}
                  disabled={openingS3Key === newS3}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sentinel-dark hover:bg-gray-800 text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <span>
                    {openingS3Key === newS3 ? "Opening..." : "View New File"}
                  </span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="overflow-x-auto border border-gray-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase text-gray-500">
                <th className="py-2 px-3 w-1/4">Field</th>
                <th className="py-2 px-3 w-[37.5%] text-red-700">Before (Old)</th>
                <th className="py-2 px-3 w-[37.5%] text-green-700">After (New)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {sortedKeys.map((key) => {
                const oldVal = oldObj[key];
                const newVal = newObj[key];
                const isChanged =
                  JSON.stringify(oldVal ?? null) !==
                  JSON.stringify(newVal ?? null);

                return (
                  <tr
                    key={key}
                    className={isChanged ? "bg-amber-50/50" : "bg-white"}
                  >
                    <td className="py-2 px-3 font-semibold text-sentinel-dark whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span>{formatLabel(key)}</span>
                        {isChanged && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold uppercase">
                            Changed
                          </span>
                        )}
                      </div>
                    </td>
                    <td
                      className={`py-2 px-3 break-words ${
                        isChanged
                          ? "bg-red-50/70 text-red-900 font-medium"
                          : "text-gray-600"
                      }`}
                    >
                      {formatValue(key, oldVal)}
                    </td>
                    <td
                      className={`py-2 px-3 break-words ${
                        isChanged
                          ? "bg-green-50/70 text-green-900 font-medium"
                          : "text-gray-800"
                      }`}
                    >
                      {formatValue(key, newVal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const selectedRecord = selectedLog
    ? getRecordDisplay(selectedLog, billNumberById)
    : null;
  const selectedHasBillNumber = selectedLog
    ? Boolean(getBillNumber(selectedLog, billNumberById))
    : false;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-sentinel-dark flex items-center gap-2">
            <History className="h-5 w-5 text-sentinel-orange" />
            <span>Activity Logs</span>
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Admin audit trail of record updates, soft deletions, and restorations •
            Total Logs: {pagination.total}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter Form */}
      <form
        onSubmit={handleApplyFilters}
        className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              Record Type
            </label>
            <select
              value={entityType}
              onChange={(e) => setEntityType(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-sentinel-dark focus:border-sentinel-orange focus:outline-none capitalize"
            >
              <option value="">All Types</option>
              {ENTITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {formatEntityTypeLabel(t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              Action
            </label>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-sentinel-dark focus:border-sentinel-orange focus:outline-none"
            >
              <option value="">All Actions</option>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              Search
            </label>
            <input
              type="text"
              value={entityId}
              onChange={(e) => setEntityId(e.target.value)}
              placeholder="Bill no or Customer email id"
              className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-sentinel-dark focus:border-sentinel-orange focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              Changed by
            </label>
            <input
              type="text"
              value={changedBy}
              onChange={(e) => setChangedBy(e.target.value)}
              placeholder="Email or name"
              className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-sentinel-dark focus:border-sentinel-orange focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              From Date
            </label>
            <div className="relative">
              <Calendar className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2 pointer-events-none" />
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
              <Calendar className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2 pointer-events-none" />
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
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs text-gray-600 hover:bg-gray-50 cursor-pointer"
            >
              Reset
            </button>
          )}
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg bg-sentinel-dark text-white text-xs font-semibold hover:bg-gray-800 cursor-pointer"
          >
            Apply Filters
          </button>
        </div>
      </form>

      {/* Logs Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin text-sentinel-orange" />
            <span>Loading activity logs...</span>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            No activity logs found for the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] uppercase text-gray-500">
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Record</th>
                  <th className="py-3 px-4">Modified By</th>
                  <th className="py-3 px-4">Before (Old)</th>
                  <th className="py-3 px-4">After (New)</th>
                  <th className="py-3 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {logs.map((log) => {
                  const recDisplay = getRecordDisplay(log, billNumberById);
                  const hasBillNo = Boolean(getBillNumber(log, billNumberById));

                  return (
                    <tr key={log.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4 whitespace-nowrap text-gray-600">
                        {log.changed_at
                          ? new Date(log.changed_at).toLocaleString("en-IN")
                          : "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {getActionBadge(log.action)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-sentinel-dark">
                          {recDisplay.primary}
                        </div>
                        {recDisplay.secondary && (
                          <div className="text-[11px] text-gray-500 font-mono">
                            {recDisplay.secondary}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-sentinel-dark">
                          {log.modified_by || "—"}
                        </div>
                        {log.modified_by_email && (
                          <div className="text-[11px] text-gray-400">
                            {log.modified_by_email}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-gray-500 font-mono text-[11px] max-w-[180px] truncate">
                        {formatDataPreview(log.old_data, hasBillNo)}
                      </td>
                      <td className="py-3 px-4 text-gray-700 font-mono text-[11px] max-w-[180px] truncate">
                        {formatDataPreview(log.new_data, hasBillNo)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setModalFileError("");
                            setSelectedLog(log);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-[11px] font-semibold text-sentinel-dark cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5 text-sentinel-orange" />
                          <span>Compare</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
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
              logs
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <label htmlFor="logs-page-limit" className="text-gray-500">
                  Rows per page:
                </label>
                <select
                  id="logs-page-limit"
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

      {/* Before / After Comparison Modal */}
      {selectedLog && selectedRecord && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-2xl w-full p-6 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4 shrink-0">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold text-sentinel-dark">
                    {selectedRecord.primary}
                  </h3>
                  {getActionBadge(selectedLog.action)}
                </div>
                {selectedRecord.secondary && (
                  <p className="text-xs font-mono text-gray-600 mt-0.5">
                    {selectedRecord.secondary}
                  </p>
                )}
                <p className="text-[11px] text-gray-500 mt-0.5">
                  By {selectedLog.modified_by || "—"} •{" "}
                  {selectedLog.changed_at
                    ? new Date(selectedLog.changed_at).toLocaleString("en-IN")
                    : "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalFileError && (
              <div className="mb-3 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger shrink-0">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalFileError}</span>
              </div>
            )}

            <div className="overflow-y-auto">
              {renderDiffTable(
                selectedLog.old_data,
                selectedLog.new_data,
                selectedHasBillNumber
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
import React, { useEffect, useState } from "react";
import {
  History,
  X,
  Loader2,
  AlertCircle,
  ExternalLink,
  FileText,
} from "lucide-react";
import { activityLogAPI, documentAPI } from "../services/api";

const CURRENCY_FIELDS = new Set(["amount", "received", "pending"]);
const DATE_ONLY_FIELDS = new Set([
  "bill_date",
  "payment_date",
  "visit_date",
  "document_date",
]);
const DATETIME_FIELDS = new Set(["created_at", "updated_at", "changed_at"]);
const HIDDEN_FIELDS = new Set(["s3_key"]);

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

export default function RecordHistoryModal({
  isOpen,
  onClose,
  entityType,
  entityId,
  title,
}) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openingS3Key, setOpeningS3Key] = useState(null);
  const [fileError, setFileError] = useState("");

  useEffect(() => {
    if (!isOpen || !entityType || !entityId) return;

    let cancelled = false;
    const fetchHistory = async () => {
      setLoading(true);
      setError("");
      setFileError("");
      setHistory([]);
      try {
        const res = await activityLogAPI.getByRecord(entityType, entityId);
        if (!cancelled) {
          setHistory(res.data?.history || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || "Failed to load record history."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchHistory();
    return () => {
      cancelled = true;
    };
  }, [isOpen, entityType, entityId]);

  if (!isOpen) return null;

  const handleOpenByS3Key = async (s3Key) => {
    if (!s3Key) return;
    setFileError("");
    setOpeningS3Key(s3Key);
    try {
      const res = await documentAPI.getSignedUrlByS3Key(s3Key);
      const url = res.data?.url || res.data?.signedUrl || res.data?.data?.url;
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        setFileError("Signed S3 URL was not returned by the server.");
      }
    } catch (err) {
      setFileError(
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
        <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-semibold">
          DELETE
        </span>
      );
    }
    if (upper === "RECOVER") {
      return (
        <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 text-[10px] font-semibold">
          RECOVER
        </span>
      );
    }
    if (upper === "CREATE") {
      return (
        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-semibold">
          CREATE
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold">
        {upper || "UPDATE"}
      </span>
    );
  };

  const renderDiffTable = (oldData, newData) => {
    const oldObj = oldData && typeof oldData === "object" ? oldData : {};
    const newObj = newData && typeof newData === "object" ? newData : {};

    const oldS3 = oldObj.s3_key;
    const newS3 = newObj.s3_key;

    const allKeys = Array.from(
      new Set([...Object.keys(oldObj), ...Object.keys(newObj)])
    ).filter((k) => !HIDDEN_FIELDS.has(k));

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
        <div className="py-4 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-lg bg-white">
          No field data recorded.
        </div>
      );
    }

    return (
      <div className="space-y-2.5">
        {(oldS3 || newS3) && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-gray-200 bg-white">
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sentinel-dark hover:bg-gray-800 text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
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

        <div className="overflow-x-auto border border-gray-200 rounded-lg bg-white">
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

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-2xl w-full p-6 max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4 shrink-0">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-sentinel-orange" />
            <div>
              <h3 className="text-base font-bold text-sentinel-dark">
                History • {title || `${entityType} #${entityId}`}
              </h3>
              <p className="text-[11px] text-gray-500 capitalize">
                {entityType} #{entityId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {fileError && (
          <div className="mb-3 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger shrink-0">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{fileError}</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-3">
          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin text-sentinel-orange" />
              <span>Loading history...</span>
            </div>
          ) : error ? (
            <div className="p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : history.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-lg bg-gray-50">
              No modification history found for this record.
            </div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-lg border border-gray-200 bg-gray-50/50 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    {getActionBadge(item.action)}
                    <span className="text-xs font-semibold text-sentinel-dark">
                      {item.modified_by || `User #${item.changed_by}`}
                    </span>
                  </div>
                  <span className="text-[11px] text-gray-500">
                    {item.changed_at
                      ? new Date(item.changed_at).toLocaleString("en-IN")
                      : "—"}
                  </span>
                </div>

                {renderDiffTable(item.old_data, item.new_data)}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

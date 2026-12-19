import React, { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Mail, Lock, AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import sentinelLogo from "../assets/logo-mark.png";

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState("");
  const [passwordChangedMsg, setPasswordChangedMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const reason = searchParams.get("reason");
    if (reason === "session_expired") {
      setSessionExpiredMsg("Your session has expired");
      setPasswordChangedMsg("");
    } else if (reason === "password_changed") {
      setPasswordChangedMsg(
        "Password changed successfully. Please login again with your new password."
      );
      setSessionExpiredMsg("");
    }
  }, [searchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSessionExpiredMsg("");
    setPasswordChangedMsg("");
    setSubmitting(true);

    try {
      await login(email.trim(), password);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const status = err.response?.status;
      if (status === 403) {
        setError("Your account is inactive. Please contact an administrator.");
      } else {
        setError(
          err.response?.data?.message ||
            "Invalid email or password. Please try again."
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 bg-[#F7FAFC]">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <img
          src={sentinelLogo}
          alt="The Sentinel Logo"
          className="mx-auto h-16 w-auto object-contain"
        />
        <h1 className="mt-4 text-2xl font-bold text-sentinel-dark">
          The Sentinel
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Advertising Receivables Recovery Portal
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-md rounded-xl border border-gray-200 sm:px-10">
          {passwordChangedMsg && (
            <div className="mb-4 p-3 rounded-lg bg-green-50 border border-green-300 flex items-center gap-2 text-xs text-green-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />
              <span>{passwordChangedMsg}</span>
            </div>
          )}

          {sessionExpiredMsg && (
            <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-300 flex items-center gap-2 text-xs text-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{sessionExpiredMsg}</span>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-sentinel-dark">
                Email Address
              </label>
              <div className="mt-1 relative">
                <Mail className="h-4 w-4 text-gray-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@sentinelassam.com"
                  className="pl-10 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-sentinel-dark">
                Password
              </label>
              <div className="mt-1 relative">
                <Lock className="h-4 w-4 text-gray-400 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-10 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-sentinel-orange hover:bg-sentinel-orange-hover transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <span>{submitting ? "Signing in..." : "Login"}</span>
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-gray-500">
            Authorized Sentinel Staff Only
          </p>
        </div>
      </div>
    </div>
  );
}

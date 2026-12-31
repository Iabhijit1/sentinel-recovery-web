import React, { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  FileText,
  LogOut,
  UserPlus,
  Menu,
  X,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  History,
  Trash2,
  CreditCard,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { authAPI } from "../services/api";
import sentinelLogo from "../assets/logo-mark.png";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Change Password Modal State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    confirm_new_password: "",
  });
  const [showFields, setShowFields] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  const handleLogout = async () => {
    try {
      await authAPI.logout();
    } catch {
      // Proceed with local logout even if API call fails
    } finally {
      logout();
      navigate("/login", { replace: true });
    }
  };

  const openPasswordModal = () => {
    setSidebarOpen(false);
    setPasswordError("");
    setPasswordForm({
      current_password: "",
      new_password: "",
      confirm_new_password: "",
    });
    setShowFields({ current: false, next: false, confirm: false });
    setShowPasswordModal(true);
  };

  const closePasswordModal = () => {
    if (changingPassword) return;
    setShowPasswordModal(false);
    setPasswordError("");
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError("");

    const { current_password, new_password, confirm_new_password } = passwordForm;

    if (!current_password || !new_password || !confirm_new_password) {
      setPasswordError("All password fields are required.");
      return;
    }

    if (new_password.length < 8) {
      setPasswordError("New password must be at least 8 characters long.");
      return;
    }

    if (new_password === current_password) {
      setPasswordError("New password must be different from your current password.");
      return;
    }

    if (new_password !== confirm_new_password) {
      setPasswordError("New password and confirm password do not match.");
      return;
    }

    setChangingPassword(true);

    try {
      await authAPI.changePassword({
        current_password,
        new_password,
        confirm_new_password,
      });

      setShowPasswordModal(false);
      logout();
      navigate("/login?reason=password_changed", { replace: true });
    } catch (err) {
      const status = err.response?.status;
      if (status === 401) {
        setPasswordError(
          err.response?.data?.message || "Current password is incorrect."
        );
      } else if (status === 404) {
        setPasswordError(
          err.response?.data?.message ||
            "User account not found or currently inactive."
        );
      } else {
        setPasswordError(
          err.response?.data?.message ||
            "Unable to change password. Please check your inputs and try again."
        );
      }
    } finally {
      setChangingPassword(false);
    }
  };

  const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/bills", label: "Bills & Documents", icon: FileText },
  { to: "/unverified-payments", label: "Unverified Payments", icon: CreditCard },
  ...(user?.role === "admin"
    ? [
        { to: "/activity-logs", label: "Activity Logs", icon: History },
        { to: "/deleted-records", label: "Recycle Bin", icon: Trash2 },
      ]
    : []),
];

  return (
    <div className="h-screen overflow-hidden flex bg-[#F7FAFC] text-sentinel-dark">
      {/* Mobile Backdrop Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar (Slide-over drawer on mobile, fixed full-height column on desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 h-full shrink-0 bg-[#141B24] text-white flex flex-col transform transition-transform duration-200 ease-in-out md:static md:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="p-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <img
              src={sentinelLogo}
              alt="The Sentinel"
              className="h-9 w-9 object-contain"
            />
            <div>
              <div className="text-sm font-bold tracking-wide">THE SENTINEL</div>
              <div className="text-[11px] text-gray-400">
                Receivables Recovery
              </div>
            </div>
          </div>

          {/* Close button (mobile only) */}
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="md:hidden text-gray-400 hover:text-white p-1 cursor-pointer"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? "bg-sentinel-orange text-white shadow-sm"
                    : "text-gray-300 hover:bg-white/10 hover:text-white"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Bottom User Profile, Change Password & Sign Out */}
        <div className="p-4 border-t border-white/10 shrink-0">
          <div className="text-sm font-semibold text-white truncate">
            {user?.name || "Staff User"}
          </div>
          <div className="text-xs text-gray-400 truncate mb-3">
            {user?.email}
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={openPasswordModal}
              className="flex items-center gap-2 text-xs text-gray-300 hover:text-white transition cursor-pointer"
            >
              <KeyRound className="h-4 w-4 text-sentinel-orange" />
              <span>Change Password</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2 text-xs text-gray-300 hover:text-white transition cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Header */}
        <header className="shrink-0 z-20 bg-white border-b border-gray-200 px-4 py-3 md:px-6 md:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Hamburger button (mobile only) */}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="md:hidden p-2 -ml-2 rounded-lg text-gray-600 hover:bg-gray-100 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <h2 className="text-sm md:text-base font-bold text-sentinel-dark truncate">
                Advertising Receivables & Document Portal
              </h2>
              <p className="text-xs text-gray-500 hidden sm:block">
                The Sentinel
              </p>
            </div>
          </div>

          {/* Admin-only button */}
          {user?.role === "admin" && (
            <button
              type="button"
              onClick={() => navigate("/users")}
              className="shrink-0 inline-flex items-center gap-1.5 md:gap-2 px-2.5 py-1.5 md:px-3.5 md:py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-sentinel-dark transition cursor-pointer"
            >
              <UserPlus className="h-4 w-4 text-sentinel-orange shrink-0" />
              <span className="hidden sm:inline">User Management</span>
              <span className="sm:hidden">Admin</span>
            </button>
          )}
        </header>

        {/* Scrollable Page Content */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-gray-200 shadow-lg max-w-md w-full p-6">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-sentinel-dark">
                  Change Password
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  You will be signed out after updating your password.
                </p>
              </div>
              <button
                type="button"
                onClick={closePasswordModal}
                disabled={changingPassword}
                className="text-gray-400 hover:text-gray-600 cursor-pointer disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {passwordError && (
              <div className="mb-4 p-3 rounded-lg bg-sentinel-danger/10 border border-sentinel-danger flex items-center gap-2 text-xs text-sentinel-danger">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  Current Password *
                </label>
                <div className="mt-1 relative">
                  <Lock className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type={showFields.current ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={passwordForm.current_password}
                    onChange={(e) =>
                      setPasswordForm({
                        ...passwordForm,
                        current_password: e.target.value,
                      })
                    }
                    placeholder="Enter current password"
                    className="pl-9 pr-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowFields((prev) => ({
                        ...prev,
                        current: !prev.current,
                      }))
                    }
                    className="absolute right-2.5 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer"
                    aria-label="Toggle current password visibility"
                  >
                    {showFields.current ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  New Password (min. 8 characters) *
                </label>
                <div className="mt-1 relative">
                  <Lock className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type={showFields.next ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={passwordForm.new_password}
                    onChange={(e) =>
                      setPasswordForm({
                        ...passwordForm,
                        new_password: e.target.value,
                      })
                    }
                    placeholder="Enter new password"
                    className="pl-9 pr-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowFields((prev) => ({ ...prev, next: !prev.next }))
                    }
                    className="absolute right-2.5 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer"
                    aria-label="Toggle new password visibility"
                  >
                    {showFields.next ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sentinel-dark">
                  Confirm New Password *
                </label>
                <div className="mt-1 relative">
                  <Lock className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type={showFields.confirm ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={passwordForm.confirm_new_password}
                    onChange={(e) =>
                      setPasswordForm({
                        ...passwordForm,
                        confirm_new_password: e.target.value,
                      })
                    }
                    placeholder="Re-enter new password"
                    className="pl-9 pr-9 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-sentinel-orange focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowFields((prev) => ({
                        ...prev,
                        confirm: !prev.confirm,
                      }))
                    }
                    className="absolute right-2.5 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer"
                    aria-label="Toggle confirm password visibility"
                  >
                    {showFields.confirm ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closePasswordModal}
                  disabled={changingPassword}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="px-4 py-2 rounded-lg bg-sentinel-orange hover:bg-sentinel-orange-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {changingPassword ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
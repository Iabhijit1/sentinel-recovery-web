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
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { authAPI } from "../services/api";
import sentinelLogo from "../assets/logo-mark.png";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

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

  const navItems = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/customers", label: "Customers", icon: Users },
    { to: "/bills", label: "Bills & Documents", icon: FileText },
  ];

  return (
    <div className="min-h-screen flex bg-[#F7FAFC] text-sentinel-dark">
      {/* Mobile Backdrop Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar (Slide-over drawer on mobile, fixed column on desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#141B24] text-white flex flex-col transform transition-transform duration-200 ease-in-out md:static md:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="p-5 flex items-center justify-between border-b border-white/10">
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

        {/* Bottom User Profile & Sign Out */}
        <div className="p-4 border-t border-white/10">
          <div className="text-sm font-semibold text-white truncate">
            {user?.name || "Staff User"}
          </div>
          <div className="text-xs text-gray-400 truncate mb-3">
            {user?.email}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2 text-xs text-gray-300 hover:text-white transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-white border-b border-gray-200 px-4 py-3 md:px-6 md:py-4 flex items-center justify-between gap-3">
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
              <span className="hidden sm:inline">Admin Registration</span>
              <span className="sm:hidden">Admin</span>
            </button>
          )}
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

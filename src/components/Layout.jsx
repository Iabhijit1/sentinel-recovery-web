import React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  FileText,
  LogOut,
  UserPlus,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import sentinelLogo from "../assets/logo-mark.png";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const navItems = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/customers", label: "Customers", icon: Users },
    { to: "/bills", label: "Bills & Documents", icon: FileText },
  ];

  return (
    <div className="min-h-screen flex bg-[#F7FAFC] text-sentinel-dark">
      {/* Sidebar */}
      <aside className="w-64 bg-sentinel-dark text-white flex flex-col shrink-0">
        <div className="p-5 border-b border-gray-800 flex items-center gap-3">
          <img
            src={sentinelLogo}
            alt="The Sentinel Logo"
            className="h-9 w-9 object-contain shrink-0"
          />
          <div>
            <div className="font-bold text-sm tracking-wide">THE SENTINEL</div>
            <div className="text-[11px] text-gray-400">Receivables Recovery</div>
          </div>
        </div>

        <nav className="flex-1 py-4 px-3 space-y-1 text-sm">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium transition ${
                  isActive
                    ? "bg-sentinel-orange text-white"
                    : "text-gray-300 hover:bg-gray-800 hover:text-white"
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-gray-800 text-xs">
          <div className="font-semibold truncate">{user?.name || "Staff User"}</div>
          <div className="text-gray-400 truncate mt-0.5">{user?.email}</div>
          <button
            onClick={handleLogout}
            className="mt-3 flex items-center gap-2 text-gray-400 hover:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-sentinel-dark">
              Advertising Receivables & Document Portal
            </h2>
            <p className="text-xs text-gray-500">
              The Sentinel
            </p>
          </div>

          {/* Placeholder button — wire to Admin Registration page later */}
          <button
            type="button"
            onClick={() => {}}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-sentinel-dark transition cursor-pointer"
          >
            <UserPlus className="h-4 w-4 text-sentinel-orange" />
            <span>Admin Registration</span>
          </button>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

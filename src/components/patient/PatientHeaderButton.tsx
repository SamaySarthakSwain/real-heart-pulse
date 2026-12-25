import { Link } from "@tanstack/react-router";
import { LogIn, LogOut, User, FileText, ChevronDown, Activity, Heart } from "lucide-react";
import { usePatientStore } from "@/store/patientStore";
import { useIsHydrated } from "@/lib/useIsHydrated";
import { useState, useRef, useEffect } from "react";

export function PatientHeaderButton() {
  const hydrated = useIsHydrated();
  const currentPatient = usePatientStore((s) => s.getCurrentPatient());
  const logout = usePatientStore((s) => s.logout);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (!hydrated) {
    return (
      <div
        className="inline-flex h-9 w-9 sm:w-28 items-center justify-center rounded-2xl border border-border/60 bg-muted/40 text-muted-foreground"
        aria-hidden="true"
      >
        <User className="h-4 w-4 opacity-60" />
      </div>
    );
  }

  if (!currentPatient) {
    return (
        <Link
        to="/login"
        className="group relative inline-flex items-center gap-1.5 sm:gap-2 rounded-2xl bg-primary px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-primary-foreground shadow-sm transition-all duration-200 hover:bg-primary-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Patient Login"
      >
        <LogIn className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        <span>Login</span>
      </Link>
    );
  }

  // If patient is logged in: show active patient badge with quick dropdown
  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setDropdownOpen(!dropdownOpen)}
        className="inline-flex items-center gap-1.5 sm:gap-2.5 rounded-2xl border border-primary/25 bg-primary/10 px-2 sm:px-3.5 py-1.5 text-sm font-medium text-foreground transition-all hover:bg-primary/15 hover:border-primary/45 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-expanded={dropdownOpen}
        aria-label="Patient Account Menu"
      >
        <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-primary text-xs font-bold text-primary-foreground shadow-xs">
          {currentPatient.name.charAt(0).toUpperCase()}
        </div>
        <div className="flex flex-col text-left leading-tight hidden sm:flex">
          <span className="text-xs font-semibold text-foreground truncate max-w-[120px]">
            {currentPatient.name}
          </span>
          <span className="text-[10px] text-muted-foreground">
            {currentPatient.age}y • {currentPatient.gender}
          </span>
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 ${
            dropdownOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {dropdownOpen && (
        <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-border bg-popover p-2 shadow-2xl backdrop-blur-xl z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="border-b border-border px-3 py-2.5">
            <p className="text-xs font-semibold text-foreground">{currentPatient.name}</p>
            <p className="text-[11px] text-muted-foreground font-mono">{currentPatient.id}</p>
            <div className="mt-1 flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-1.5 text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-status-ok animate-pulse" />
                <span>Active Session</span>
              </div>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                  currentPatient.hasCompletedAssessment
                    ? "bg-status-ok-bg text-status-ok border-status-ok-border"
                    : "bg-status-warn-bg text-status-warn border-status-warn-border"
                }`}
              >
                {currentPatient.hasCompletedAssessment ? "Profile Complete" : "Intake Needed"}
              </span>
            </div>
          </div>

          <div className="py-1 space-y-0.5">
            <Link
              to="/patient"
              search={{ tab: "advanced" }}
              onClick={() => setDropdownOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <Heart className="h-4 w-4 text-primary" />
              <span>Advanced Monitoring</span>
            </Link>

            <Link
              to="/patient"
              search={{ tab: "overview" }}
              onClick={() => setDropdownOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <User className="h-4 w-4 text-primary" />
              <span>Patient Profile & Details</span>
            </Link>

            <Link
              to="/patient"
              search={{ tab: "records" }}
              onClick={() => setDropdownOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <FileText className="h-4 w-4 text-primary" />
              <span>Past Testing Records</span>
            </Link>

            <Link
              to="/dashboard"
              onClick={() => setDropdownOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <Activity className="h-4 w-4 text-status-ok" />
              <span>Live Biometric Stream</span>
            </Link>
          </div>

          <div className="border-t border-border/60 pt-1">
            <button
              onClick={() => {
                logout();
                setDropdownOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

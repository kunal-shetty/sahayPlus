"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  LayoutDashboard,
  BarChart3,
  FileText,
  Smile,
  Calendar,
  Clock,
  Stethoscope,
  Pill,
  Users,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  MessageCircle,
  ShieldAlert,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

interface NavItemProps {
  label: string;
  icon: React.ElementType;
  active: boolean;
  onClick: () => void;
  isCollapsed: boolean;
}

function NavItem({
  label,
  icon: Icon,
  active,
  onClick,
  isCollapsed,
}: NavItemProps) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      title={isCollapsed ? label : undefined}
      className={cn(
        "flex h-10 w-full items-center rounded-full text-left text-sm font-medium transition-colors",
        isCollapsed ? "justify-center" : "gap-3 px-3",
        active
          ? "bg-mint font-bold text-primary"
          : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
      )}
    >
      <Icon className={cn("h-[18px] w-[18px] shrink-0", active && "text-primary")} />
      {!isCollapsed && <span>{label}</span>}
    </button>
  );
}

/** Remembered here because Home and the other pages each mount their own menu. */
let menuCollapsed = false;

export function CaregiverLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isCollapsed, setIsCollapsed] = useState(menuCollapsed);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const mainRef = React.useRef<HTMLElement>(null);

  // Monitor breakpoint (lg = 1024px) for desktop vs mobile drawer behavior
  React.useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent | MediaQueryList) => {
      setIsDesktop(e.matches);
      if (e.matches) {
        setIsMobileMenuOpen(false);
      }
    };
    setIsDesktop(mql.matches);
    try {
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    } catch {
      mql.addListener(onChange);
      return () => mql.removeListener(onChange);
    }
  }, []);

  // Scroll content to top whenever navigating to a new route
  React.useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [pathname]);

  const navGroups = [
    {
      label: "Every day",
      items: [
        { label: "Home", icon: LayoutDashboard, path: "/dashboard" },
        { label: "Messages", icon: MessageCircle, path: "/caregiver/messages" },
        { label: "Emergency", icon: ShieldAlert, path: "/caregiver/emergency" },
        { label: "Care notes", icon: FileText, path: "/caregiver/notes" },
      ],
    },
    {
      label: "How it is going",
      items: [
        { label: "Care timeline", icon: Clock, path: "/caregiver/timeline" },
        { label: "Wellness", icon: Smile, path: "/caregiver/wellness" },
        { label: "Analytics", icon: BarChart3, path: "/caregiver/analytics" },
        { label: "History", icon: Calendar, path: "/caregiver/history" },
      ],
    },
    {
      label: "Care team",
      items: [
        { label: "Doctor prep", icon: Stethoscope, path: "/caregiver/doctor-prep" },
        { label: "Pharmacist", icon: Pill, path: "/caregiver/pharmacist" },
        { label: "Roles & status", icon: Users, path: "/caregiver/roles" },
      ],
    },
  ];

  const handleNavClick = (path: string) => {
    router.push(path);
    setIsMobileMenuOpen(false);
  };

  return (
    <div className="flex h-screen w-full bg-background text-foreground font-sans overflow-hidden print:h-auto print:overflow-visible">
      {/* Mobile Menu Toggle */}
      <button
        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        className="lg:hidden fixed top-4 left-4 z-50 w-10 h-10 rounded-lg border border-border bg-card text-foreground flex items-center justify-center hover:bg-secondary transition-colors print:hidden"
        aria-label={isMobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
      >
        {isMobileMenuOpen ? (
          <X className="w-5 h-5" />
        ) : (
          <Menu className="w-5 h-5" />
        )}
      </button>

      {/* Sidebar - Fixed on desktop / Off-canvas drawer on mobile */}
      <motion.aside
        inert={!isDesktop && !isMobileMenuOpen}
        initial={false}
        animate={{
          width: isDesktop ? (isCollapsed ? 80 : 260) : 260,
          x: isDesktop ? 0 : isMobileMenuOpen ? 0 : -280,
        }}
        transition={{ duration: 0.25, ease: "easeInOut" }}
        className={cn(
          "z-40 h-full bg-card border-r border-border flex flex-col shrink-0 select-none print:hidden",
          "fixed inset-y-0 left-0 lg:static lg:h-full",
          !isDesktop && !isMobileMenuOpen && "pointer-events-none",
        )}
      >
        <div className={cn("flex h-16 shrink-0 items-center px-6", isCollapsed && isDesktop && "justify-center px-0")}>
          <img src="/art/logo.svg" alt={isCollapsed && isDesktop ? "Sahay+" : ""} className="h-9 w-9" />
          {!(isCollapsed && isDesktop) && <span className="ml-2 text-xl font-extrabold">Sahay+</span>}
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto no-scrollbar py-2">
          {navGroups.map((group, i) => (
            <div key={group.label} role="group" aria-label={group.label} className={cn("space-y-0.5", i > 0 && "pt-3")}>
              {!(isDesktop && isCollapsed) && (
                <p aria-hidden className="px-3 pb-1 text-xs font-semibold text-muted-foreground">
                  {group.label}
                </p>
              )}
              {group.items.map((item) => (
                <NavItem
                  key={item.path}
                  label={item.label}
                  icon={item.icon}
                  active={pathname === item.path}
                  onClick={() => handleNavClick(item.path)}
                  isCollapsed={isDesktop && isCollapsed}
                />
              ))}
            </div>
          ))}
        </nav>

        {/* Footer / Collapse Toggle (desktop only) */}
        <div className="p-3 border-t border-border shrink-0 hidden lg:block">
          <button
            onClick={() => {
              menuCollapsed = !isCollapsed;
              setIsCollapsed(menuCollapsed);
            }}
            className="w-full flex h-10 items-center gap-3 px-3 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? (
              <ChevronRight className="w-5 h-5 mx-auto" />
            ) : (
              <div className="flex items-center gap-3">
                <ChevronLeft className="w-5 h-5" />
                <span className="font-medium text-sm">Collapse menu</span>
              </div>
            )}
          </button>
        </div>
      </motion.aside>

      {/* Overlay for mobile menu */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Main Content Area - Independently scrollable */}
      <main ref={mainRef} className="flex-1 h-full min-w-0 overflow-y-auto pt-14 lg:pt-0 print:pt-0 print:h-auto print:overflow-visible">
        {children}
      </main>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarCheck2,
  LayoutDashboard,
  Dumbbell,
  Briefcase,
  Compass,
  ClipboardList,
  Settings,
  LogOut,
  Lock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";
import { createClient } from "@/lib/supabase/client";

const NAV_ITEMS = [
  { href: "/today", label: "Today", icon: CalendarCheck2 },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/training", label: "Training", icon: Dumbbell },
  { href: "/career", label: "Career", icon: Briefcase },
  { href: "/experiences", label: "Life", icon: Compass },
  { href: "/reviews", label: "Reviews", icon: ClipboardList },
  { href: "/settings", label: "Settings", icon: Settings },
];

const MOBILE_NAV = [
  { href: "/today", label: "Today", icon: CalendarCheck2 },
  { href: "/dashboard", label: "Stats", icon: LayoutDashboard },
  { href: "/training", label: "Train", icon: Dumbbell },
  { href: "/career", label: "Career", icon: Briefcase },
  { href: "/reviews", label: "Review", icon: ClipboardList },
];

export function AppShell({
  children,
  userEmail,
  goalYear,
}: {
  children: React.ReactNode;
  userEmail: string;
  goalYear: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Desktop sidebar */}
      <aside className="no-print hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border bg-card">
        <div className="flex h-14 items-center justify-between px-4 border-b border-border">
          <Link href="/today" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground tabular-nums">
              {String(goalYear).slice(-2)}
            </span>
            <span className="text-sm">{goalYear} Tracker</span>
          </Link>
          <ThemeToggle />
        </div>

        <nav className="flex-1 space-y-0.5 p-3" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/today" && pathname.startsWith(`${item.href}/`));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-3 space-y-2">
          <div className="flex items-center gap-2 px-2 py-1 text-[11px] text-muted-foreground">
            <Lock className="h-3 w-3 shrink-0" />
            <span className="truncate" title={userEmail}>
              {userEmail}
            </span>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{signingOut ? "Signing out…" : "Sign out"}</span>
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col lg:pl-60 min-w-0">
        {/* Mobile top bar */}
        <header className="no-print sticky top-0 z-30 flex h-12 items-center justify-between border-b border-border bg-card/95 backdrop-blur px-4 lg:hidden">
          <Link href="/today" className="flex items-center gap-2 font-semibold text-sm">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground tabular-nums">
              {String(goalYear).slice(-2)}
            </span>
            <span>{goalYear} Tracker</span>
          </Link>
          <div className="flex items-center gap-1">
            <Link
              href="/experiences"
              className={cn(
                "rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground",
                pathname.startsWith("/experiences") && "text-primary"
              )}
              aria-label="Experiences"
            >
              <Compass className="h-4 w-4" />
            </Link>
            <Link
              href="/settings"
              className={cn(
                "rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground",
                pathname.startsWith("/settings") && "text-primary"
              )}
              aria-label="Settings"
            >
              <Settings className="h-4 w-4" />
            </Link>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-4 sm:px-6 sm:py-6 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur pb-safe lg:hidden"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5">
          {MOBILE_NAV.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/today" && pathname.startsWith(`${item.href}/`));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

"use client";

import * as React from "react";
import { CheckCircle2, CloudOff, Loader2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type SyncState = "idle" | "syncing" | "saved" | "offline" | "error";

export function SyncBadge({
  state,
  message,
  className,
}: {
  state: SyncState;
  message?: string | null;
  className?: string;
}) {
  const [isOnline, setIsOnline] = React.useState(true);

  React.useEffect(() => {
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const effective: SyncState = !isOnline ? "offline" : state;

  if (effective === "idle") return null;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        effective === "saved" && "border-success/30 bg-success/10 text-success",
        effective === "syncing" && "border-primary/30 bg-primary/10 text-primary",
        effective === "offline" && "border-warning/30 bg-warning/10 text-warning",
        effective === "error" && "border-danger/30 bg-danger/10 text-danger",
        className
      )}
      role="status"
      aria-live="polite"
    >
      {effective === "syncing" && <Loader2 className="h-3 w-3 animate-spin" />}
      {effective === "saved" && <CheckCircle2 className="h-3 w-3" />}
      {effective === "offline" && <CloudOff className="h-3 w-3" />}
      {effective === "error" && <AlertCircle className="h-3 w-3" />}
      <span>
        {message ??
          (effective === "syncing"
            ? "Saving…"
            : effective === "saved"
            ? "Saved"
            : effective === "offline"
            ? "Offline"
            : "Save failed")}
      </span>
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/50 px-6 py-10 text-center">
      {icon && <div className="mb-3 text-muted-foreground">{icon}</div>}
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

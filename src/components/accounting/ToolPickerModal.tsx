"use client";

import * as React from "react";
import { Lock, CheckCircle2, Sparkles, ArrowUpRight } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

export interface CatalogToolItem {
  id: string;
  name: string;
  category: string;
  description: string;
  monthlyPriceNgn: number;
  annualPriceNgn: number;
  tierLabel: string;
  isCoreIncluded: boolean;
  status: "ACTIVE" | "LOCKED";
  lockReason: string | null;
  targetView?: "overview" | "books" | "operations" | "reports";
  targetSubTab?: string;
  features: string[];
}

export function ToolPickerModal({
  isOpen,
  onClose,
  packageName,
  tools,
  onLaunchTool,
}: {
  isOpen: boolean;
  onClose: () => void;
  packageName: string;
  tools: CatalogToolItem[];
  onLaunchTool: (tool: CatalogToolItem) => void;
}) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [filter, setFilter] = React.useState<"ALL" | "ACTIVE" | "LOCKED" | "BANKING_PAYOUTS" | "TAX_AI">("ALL");
  const [billing, setBilling] = React.useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [requestingId, setRequestingId] = React.useState<string | null>(null);

  const filtered = tools.filter((t) => {
    if (filter === "ACTIVE") return t.status === "ACTIVE";
    if (filter === "LOCKED") return t.status === "LOCKED";
    if (filter === "BANKING_PAYOUTS") return t.category === "BANKING_PAYOUTS";
    if (filter === "TAX_AI") return t.category === "TAX_COMPLIANCE" || t.category === "AI_AUTOMATION";
    return true;
  });

  const handleRequestUpgrade = async (tool: CatalogToolItem) => {
    setRequestingId(tool.id);
    try {
      const res = await fetch("/api/accounting/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_upgrade", toolId: tool.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit upgrade request");
      toastSuccess("Upgrade Request Sent", data.message);
    } catch (err: unknown) {
      toastError("Request Failed", err instanceof Error ? err.message : "Could not request upgrade");
    } finally {
      setRequestingId(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Financial Tools Marketplace & Add-On Picker"
      description={`Current Plan: ${packageName} • Unlock enterprise banking, tax e-filing & AI modules as your business scales.`}
      maxWidth="xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "ALL", label: `All (${tools.length})` },
              { id: "ACTIVE", label: `Active (${tools.filter((t) => t.status === "ACTIVE").length})` },
              { id: "LOCKED", label: `Locked Add-Ons (${tools.filter((t) => t.status === "LOCKED").length})` },
              { id: "BANKING_PAYOUTS", label: "Banking & Payouts" },
              { id: "TAX_AI", label: "Tax & AI" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id as any)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  filter === f.id
                    ? "bg-[#ED2618] text-white"
                    : "bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center rounded-xl border border-slate-200 dark:border-white/10 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setBilling("MONTHLY")}
              className={`rounded-lg px-2.5 py-1 font-semibold ${billing === "MONTHLY" ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "text-slate-500"}`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBilling("ANNUAL")}
              className={`rounded-lg px-2.5 py-1 font-semibold ${billing === "ANNUAL" ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "text-slate-500"}`}
            >
              Annual
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
          {filtered.map((tool) => {
            const isLocked = tool.status === "LOCKED";
            const price = billing === "ANNUAL" ? tool.annualPriceNgn : tool.monthlyPriceNgn;
            return (
              <div
                key={tool.id}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                  isLocked
                    ? "border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02]"
                    : "border-emerald-200/80 dark:border-emerald-500/20 bg-emerald-50/30 dark:bg-emerald-500/5"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isLocked ? (
                        <Badge variant="warning">
                          <Lock className="h-3 w-3 mr-1" />
                          Not available on this package yet
                        </Badge>
                      ) : (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          Active
                        </Badge>
                      )}
                      <Badge variant="outline">{tool.tierLabel}</Badge>
                    </div>
                    <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white shrink-0">
                      {tool.isCoreIncluded
                        ? "Included"
                        : `₦${price.toLocaleString()}/${billing === "ANNUAL" ? "yr" : "mo"}`}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">{tool.name}</h4>
                  <p className="text-xs text-slate-500 leading-relaxed">{tool.description}</p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {tool.features.map((feat) => (
                      <span
                        key={feat}
                        className="rounded-lg bg-white dark:bg-black/30 border border-slate-200/70 dark:border-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300"
                      >
                        {feat}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-1 flex justify-end">
                  {isLocked ? (
                    <Button
                      size="sm"
                      variant="outline"
                      isLoading={requestingId === tool.id}
                      onClick={() => handleRequestUpgrade(tool)}
                      leftIcon={<Sparkles className="h-3.5 w-3.5 text-[#ED2618]" />}
                    >
                      Request Package Upgrade
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        onLaunchTool(tool);
                        onClose();
                      }}
                      rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                    >
                      Open Tool
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

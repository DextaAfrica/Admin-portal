"use client";

import * as React from "react";
import {
  Zap,
  Plus,
  Trash2,
  Power,
  Clock,
  Activity,
  CheckCircle2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

export interface AutomationRuleItem {
  id: string;
  name: string;
  triggerEvent: string;
  conditions?: string | null;
  actionType: string;
  isEnabled: boolean;
  executionCount: number;
  lastTriggeredAt?: string | Date | null;
}

const TRIGGER_OPTIONS = [
  { value: "APPROVAL_CREATED", label: "Approval Request Created" },
  { value: "APPROVAL_GRANTED", label: "Approval Request Granted" },
  { value: "APPROVAL_REJECTED", label: "Approval Request Rejected" },
  { value: "TRANSACTION_SETTLED", label: "Treasury Transaction Settled" },
  { value: "EMAIL_RECEIVED", label: "Corporate Email Logged" },
];

const ACTION_OPTIONS = [
  { value: "EMAIL_NOTIFICATION", label: "Send Automated Corporate Email" },
  { value: "DASHBOARD_ALERT", label: "Push Dashboard Alert" },
  { value: "TREASURY_LEDGER_POST", label: "Post to Treasury Ledger" },
  { value: "MULTI_NOTIFY", label: "Email + Dashboard Multi-Notify" },
];

export function AutomationsPanel({
  initialRules,
  canManage,
}: {
  initialRules: AutomationRuleItem[];
  canManage: boolean;
}) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [rules, setRules] = React.useState<AutomationRuleItem[]>(initialRules || []);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [name, setName] = React.useState("");
  const [triggerEvent, setTriggerEvent] = React.useState("APPROVAL_CREATED");
  const [actionType, setActionType] = React.useState("MULTI_NOTIFY");
  const [conditions, setConditions] = React.useState("");

  const enabledCount = rules.filter((r) => r.isEnabled).length;
  const totalExecutions = rules.reduce((sum, r) => sum + (r.executionCount || 0), 0);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toastError("Please provide an automation rule name.");
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), triggerEvent, actionType, conditions }),
      });
      const data = await res.json();
      if (!res.ok) {
        toastError(data.error || "Failed to create automation rule");
        return;
      }
      setRules((prev) => [data.rule, ...prev]);
      setName("");
      setConditions("");
      setModalOpen(false);
      toastSuccess("Automation rule created and enabled.");
    } catch {
      toastError("Network error while creating automation rule.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggle = async (rule: AutomationRuleItem) => {
    setBusyId(rule.id);
    try {
      const res = await fetch("/api/automations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: rule.id, isEnabled: !rule.isEnabled }),
      });
      const data = await res.json();
      if (!res.ok) {
        toastError(data.error || "Failed to update automation rule");
        return;
      }
      setRules((prev) => prev.map((r) => (r.id === rule.id ? data.rule : r)));
      toastSuccess(`Rule ${data.rule.isEnabled ? "enabled" : "paused"}.`);
    } catch {
      toastError("Network error while updating rule.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/automations?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toastError(data.error || "Failed to delete rule");
        return;
      }
      setRules((prev) => prev.filter((r) => r.id !== id));
      toastSuccess("Automation rule removed.");
    } catch {
      toastError("Network error while deleting rule.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Configured Rules
            </span>
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
              {rules.length}
            </div>
          </div>
          <Zap className="h-5 w-5 text-[#ED2618]" />
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Workflows
            </span>
            <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
              {enabledCount}
            </div>
          </div>
          <CheckCircle2 className="h-5 w-5 text-emerald-500" />
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Executions
            </span>
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
              {totalExecutions.toLocaleString()}
            </div>
          </div>
          <Activity className="h-5 w-5 text-blue-500" />
        </div>
      </div>

      {/* Main Rules Container */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 sm:px-6 py-5 border-b border-slate-100 dark:border-white/[0.06]">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Workflow Automation Rules
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Automated routing for inter-department approvals, treasury ledger posting, and alerts.
            </p>
          </div>
          {canManage && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => setModalOpen(true)}
              leftIcon={<Plus className="h-4 w-4" />}
              className="w-full sm:w-auto justify-center"
            >
              New Automation Rule
            </Button>
          )}
        </div>

        {rules.length === 0 ? (
          <div className="p-8 sm:p-12 text-center space-y-3">
            <div className="h-11 w-11 rounded-2xl bg-red-500/10 text-[#ED2618] flex items-center justify-center mx-auto">
              <Zap className="h-5 w-5" />
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              No Custom Automation Rules Configured
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Core approval routing, SMTP notifications, and treasury ledger auto-posting are active by default. Add custom rules to track and govern departmental triggers.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-5 sm:px-6 py-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        rule.isEnabled ? "bg-emerald-500" : "bg-slate-400"
                      }`}
                    />
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {rule.name}
                    </h4>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300">
                      {rule.triggerEvent}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-red-500/10 text-[#ED2618]">
                      {rule.actionType}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span>Executed {rule.executionCount || 0} times</span>
                    <span>&bull;</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {rule.lastTriggeredAt
                        ? `Last run ${new Date(rule.lastTriggeredAt).toLocaleDateString()}`
                        : "Never triggered"}
                    </span>
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center gap-2 shrink-0 self-end md:self-auto">
                    <button
                      type="button"
                      disabled={busyId === rule.id}
                      onClick={() => handleToggle(rule)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        rule.isEnabled
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                          : "bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{rule.isEnabled ? "Active" : "Paused"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rule.id}
                      onClick={() => handleDelete(rule.id)}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Delete rule"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Automation Rule Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1017] p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/[0.06]">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Create Automation Rule
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Automate notifications and cross-department actions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRule} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Rule Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Escalate High-Value Procurement Clearances"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    When Triggered By
                  </label>
                  <select
                    value={triggerEvent}
                    onChange={(e) => setTriggerEvent(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
                  >
                    {TRIGGER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Execute Action
                  </label>
                  <select
                    value={actionType}
                    onChange={(e) => setActionType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
                  >
                    {ACTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Optional Condition Note
                </label>
                <input
                  type="text"
                  value={conditions}
                  onChange={(e) => setConditions(e.target.value)}
                  placeholder="e.g. amount > 10000 or priority == URGENT"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                  className="w-full sm:w-auto justify-center"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto justify-center"
                >
                  {isSubmitting ? "Saving..." : "Save & Enable Rule"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

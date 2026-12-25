"use client";

import * as React from "react";
import {
  Lock,
  Unlock,
  Upload,
  FileSpreadsheet,
  Download,
  FileText,
  Plus,
  Save,
  ShieldCheck,
  Mail,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";

interface VaultDoc {
  id: string;
  title: string;
  category: string;
  fileName: string;
  fileSize: number;
  sha256Hash: string;
  scanStatus: string;
  uploadedBy: string;
  createdAt: string;
}

export function SpreadsheetStudio() {
  const { success: toastSuccess, error: toastError } = useToast();
  const [unlocked, setUnlocked] = React.useState(false);
  const [documents, setDocuments] = React.useState<VaultDoc[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isBusy, setIsBusy] = React.useState(false);

  // OTP Unlock State
  const [otpSent, setOtpSent] = React.useState(false);
  const [otpCode, setOtpCode] = React.useState("");

  // Upload State
  const [uploadTitle, setUploadTitle] = React.useState("");
  const [uploadCategory, setUploadCategory] = React.useState("TEMPLATE");
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Active Spreadsheet Editor State
  const [activeDoc, setActiveDoc] = React.useState<{
    id: string;
    title: string;
    fileName: string;
    sheets: Record<string, Array<Array<string | number>>>;
  } | null>(null);
  const [activeSheetName, setActiveSheetName] = React.useState("");

  const loadVault = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/accounting/vault?action=status");
      const data = await res.json();
      if (res.ok) {
        setUnlocked(Boolean(data.unlocked));
        setDocuments(data.documents || []);
      }
    } catch {
      toastError("Vault Error", "Could not load Finance Document Vault.");
    } finally {
      setIsLoading(false);
    }
  }, [toastError]);

  React.useEffect(() => {
    loadVault();
  }, [loadVault]);

  const requestOtp = async () => {
    setIsBusy(true);
    try {
      const res = await fetch("/api/accounting/vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_otp" }),
      });
      if (!res.ok) throw new Error("Failed to dispatch OTP");
      setOtpSent(true);
      toastSuccess("OTP Sent", "Check your synchronized inbox for the 6-digit Finance Vault code.");
    } catch (err: unknown) {
      toastError("OTP Error", err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setIsBusy(false);
    }
  };

  const verifyOtp = async () => {
    setIsBusy(true);
    try {
      const res = await fetch("/api/accounting/vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_otp", code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid OTP");
      setUnlocked(true);
      setOtpSent(false);
      setOtpCode("");
      toastSuccess("Finance Vault Unlocked", "Decryption session active for 30 minutes.");
    } catch (err: unknown) {
      toastError("Verification Failed", err instanceof Error ? err.message : "Invalid code");
    } finally {
      setIsBusy(false);
    }
  };

  const lockVault = async () => {
    await fetch("/api/accounting/vault", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "lock" }),
    });
    setUnlocked(false);
    setActiveDoc(null);
    toastSuccess("Vault Locked", "Encrypted session closed.");
  };

  const handleUpload = async (file: File) => {
    setIsBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", uploadTitle.trim() || file.name);
      fd.append("category", uploadCategory);
      const res = await fetch("/api/accounting/vault", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setUploadTitle("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      toastSuccess("Scanned & Encrypted", `${file.name} verified (SHA-256) and stored with AES-256-GCM.`);
      await loadVault();
    } catch (err: unknown) {
      toastError("Upload Blocked", err instanceof Error ? err.message : "Could not upload file");
    } finally {
      setIsBusy(false);
    }
  };

  const openSpreadsheet = async (docId: string) => {
    setIsBusy(true);
    try {
      const res = await fetch(`/api/accounting/vault?action=open&id=${encodeURIComponent(docId)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not open document");
      if (!data.document?.sheets) {
        toastError("Not a Spreadsheet", "Use Download to view non-spreadsheet files.");
        return;
      }
      const sheetNames = Object.keys(data.document.sheets);
      setActiveDoc({
        id: data.document.id,
        title: data.document.title,
        fileName: data.document.fileName,
        sheets: data.document.sheets,
      });
      setActiveSheetName(sheetNames[0] || "Sheet1");
    } catch (err: unknown) {
      toastError("Open Failed", err instanceof Error ? err.message : "Vault is locked");
    } finally {
      setIsBusy(false);
    }
  };

  const saveSpreadsheet = async () => {
    if (!activeDoc) return;
    setIsBusy(true);
    try {
      const res = await fetch("/api/accounting/vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_sheet", id: activeDoc.id, sheets: activeDoc.sheets }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      toastSuccess("Encrypted & Saved", "Spreadsheet changes saved as AES-256-GCM .xlsx.");
      await loadVault();
    } catch (err: unknown) {
      toastError("Save Error", err instanceof Error ? err.message : "Failed to save spreadsheet");
    } finally {
      setIsBusy(false);
    }
  };

  const currentRows = activeDoc && activeSheetName ? activeDoc.sheets[activeSheetName] || [] : [];
  const maxCols = Math.max(4, ...currentRows.map((r) => r.length));

  const updateCell = (rIdx: number, cIdx: number, val: string) => {
    if (!activeDoc || !activeSheetName) return;
    setActiveDoc((prev) => {
      if (!prev) return prev;
      const rows = (prev.sheets[activeSheetName] || []).map((r) => [...r]);
      while (rows[rIdx].length <= cIdx) rows[rIdx].push("");
      const num = Number(val);
      rows[rIdx][cIdx] = val !== "" && !Number.isNaN(num) && /^-?\d+(\.\d+)?$/.test(val.trim()) ? num : val;
      return { ...prev, sheets: { ...prev.sheets, [activeSheetName]: rows } };
    });
  };

  const addRow = () => {
    if (!activeDoc || !activeSheetName) return;
    setActiveDoc((prev) => {
      if (!prev) return prev;
      const rows = [...(prev.sheets[activeSheetName] || []), Array(maxCols).fill("")];
      return { ...prev, sheets: { ...prev.sheets, [activeSheetName]: rows } };
    });
  };

  const addColumn = () => {
    if (!activeDoc || !activeSheetName) return;
    setActiveDoc((prev) => {
      if (!prev) return prev;
      const rows = (prev.sheets[activeSheetName] || []).map((r, i) => [
        ...r,
        i === 0 ? `Col ${maxCols + 1}` : "",
      ]);
      return { ...prev, sheets: { ...prev.sheets, [activeSheetName]: rows } };
    });
  };

  return (
    <div className="space-y-4">
      {/* Zero-Trust Vault Security Bar */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${unlocked ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-[#ED2618]"}`}>
            {unlocked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Encrypted Finance Document Vault &amp; Excel Studio</h3>
              <Badge variant={unlocked ? "success" : "warning"}>{unlocked ? "Unlocked (30m)" : "Locked"}</Badge>
            </div>
            <p className="text-[11px] text-slate-500">AES-256-GCM encrypted at rest &bull; SHA-256 malware scan &bull; In-app Excel editing &amp; watermarked PDF conversion</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!unlocked ? (
            <>
              <Button size="sm" variant="outline" isLoading={isBusy} onClick={requestOtp} leftIcon={<Mail className="h-3.5 w-3.5" />}>
                Send Vault OTP
              </Button>
              {otpSent && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="6-digit OTP"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    className="w-28 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2.5 py-1.5 text-xs font-mono"
                  />
                  <Button size="sm" variant="primary" isLoading={isBusy} onClick={verifyOtp}>
                    Unlock
                  </Button>
                </div>
              )}
            </>
          ) : (
            <Button size="sm" variant="outline" onClick={lockVault} leftIcon={<Lock className="h-3.5 w-3.5" />}>
              Lock Vault
            </Button>
          )}
        </div>
      </div>

      {/* Upload & Scan Bar */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
        <input
          placeholder="Document / Template Title (optional)"
          value={uploadTitle}
          onChange={(e) => setUploadTitle(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs"
        />
        <select
          value={uploadCategory}
          onChange={(e) => setUploadCategory(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs"
        >
          <option value="TEMPLATE">Accounting Template (.xlsx/.csv)</option>
          <option value="BANK_STATEMENT">Bank Statement</option>
          <option value="RECONCILIATION">Reconciliation Sheet</option>
          <option value="TAX_FILING">Tax / FIRS / PenCom Schedule</option>
          <option value="AUDIT_PACK">Audit Pack / Supporting Doc</option>
        </select>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleUpload(f);
          }}
          className="text-xs md:col-span-2 file:mr-3 file:rounded-lg file:border-0 file:bg-[#ED2618] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white cursor-pointer"
        />
      </div>

      {/* In-App Spreadsheet Editor */}
      {activeDoc && unlocked && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              <span className="text-sm font-bold text-slate-900 dark:text-white">{activeDoc.title}</span>
              <Badge variant="outline">{activeDoc.fileName}</Badge>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="outline" onClick={addRow} leftIcon={<Plus className="h-3 w-3" />}>Row</Button>
              <Button size="sm" variant="outline" onClick={addColumn} leftIcon={<Plus className="h-3 w-3" />}>Col</Button>
              <Button size="sm" variant="primary" isLoading={isBusy} onClick={saveSpreadsheet} leftIcon={<Save className="h-3.5 w-3.5" />}>
                Save Encrypted
              </Button>
              <Button size="sm" variant="outline" onClick={() => window.open(`/api/accounting/vault?action=download&id=${activeDoc.id}&format=pdf`, "_blank")} leftIcon={<FileText className="h-3.5 w-3.5" />}>
                Convert to PDF
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setActiveDoc(null)}>Close</Button>
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto">
            {Object.keys(activeDoc.sheets).map((sName) => (
              <button
                key={sName}
                type="button"
                onClick={() => setActiveSheetName(sName)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                  activeSheetName === sName
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300"
                }`}
              >
                {sName}
              </button>
            ))}
          </div>

          <div className="overflow-auto max-h-[380px] border border-slate-200 dark:border-white/10 rounded-xl">
            <table className="w-full text-xs border-collapse">
              <tbody>
                {currentRows.map((row, rIdx) => (
                  <tr key={rIdx} className={rIdx === 0 ? "bg-slate-100 dark:bg-white/10 font-bold" : "border-t border-slate-100 dark:border-white/5"}>
                    <td className="px-2 py-1 text-[10px] font-mono text-slate-400 bg-slate-50 dark:bg-black/30 border-r border-slate-200 dark:border-white/10 w-8 text-center">
                      {rIdx + 1}
                    </td>
                    {Array.from({ length: maxCols }, (_, cIdx) => (
                      <td key={cIdx} className="border-r border-slate-100 dark:border-white/5 min-w-[110px]">
                        <input
                          value={String(row[cIdx] ?? "")}
                          onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                          className={`w-full bg-transparent px-2 py-1.5 outline-none focus:bg-red-50/40 dark:focus:bg-red-500/10 ${rIdx === 0 ? "font-bold" : ""}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Vault Documents Table */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="border-b border-slate-100 dark:border-white/10 text-slate-500">
            <tr>
              <th className="py-2 text-left">Document</th>
              <th className="py-2 text-left">Category</th>
              <th className="py-2 text-left">Security Scan</th>
              <th className="py-2 text-left">Uploaded By</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {isLoading ? (
              <tr><td colSpan={5} className="py-6 text-center text-slate-400">Loading encrypted vault...</td></tr>
            ) : documents.length === 0 ? (
              <tr><td colSpan={5} className="py-6 text-center text-slate-400">No encrypted templates or documents uploaded yet.</td></tr>
            ) : (
              documents.map((doc) => {
                const isSheet = /\.(xlsx|xls|csv)$/i.test(doc.fileName);
                return (
                  <tr key={doc.id}>
                    <td className="py-2.5">
                      <div className="font-bold text-slate-900 dark:text-white">{doc.title}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {doc.fileName} &bull; SHA256: {doc.sha256Hash.slice(0, 12)}...
                      </div>
                    </td>
                    <td className="py-2.5"><Badge variant="outline">{doc.category}</Badge></td>
                    <td className="py-2.5">
                      <Badge variant="success">
                        <ShieldCheck className="h-3 w-3 mr-1" />
                        {doc.scanStatus}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-slate-500">{doc.uploadedBy}</td>
                    <td className="py-2.5 text-right space-x-2">
                      {isSheet && (
                        <button
                          type="button"
                          disabled={!unlocked}
                          onClick={() => openSpreadsheet(doc.id)}
                          className={`font-semibold ${unlocked ? "text-emerald-600 hover:underline" : "text-slate-400 cursor-not-allowed"}`}
                        >
                          Edit Sheet
                        </button>
                      )}
                      {isSheet && (
                        <button
                          type="button"
                          disabled={!unlocked}
                          onClick={() => window.open(`/api/accounting/vault?action=download&id=${doc.id}&format=pdf`, "_blank")}
                          className={`font-semibold ${unlocked ? "text-[#ED2618] hover:underline" : "text-slate-400 cursor-not-allowed"}`}
                        >
                          PDF
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!unlocked}
                        onClick={() => window.open(`/api/accounting/vault?action=download&id=${doc.id}&format=raw`, "_blank")}
                        className={`${unlocked ? "text-sky-600 hover:underline" : "text-slate-400 cursor-not-allowed"}`}
                      >
                        <Download className="inline h-3 w-3 mr-0.5" />Export
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import { FileText, FolderOpen, Loader2, RefreshCw, Search, UploadCloud } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

export interface VaultAssetItem {
  id: string;
  url: string;
  fileName: string;
  fileSize: number;
  mimeType?: string;
  folder: string;
}

interface R2AssetVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (asset: VaultAssetItem) => void;
  defaultFolder?: string;
  uploadFolder?: string;
  kind?: "image" | "all";
  title?: string;
  description?: string;
  accept?: string;
}

const FOLDERS = [
  { id: "all", label: "All Files" },
  { id: "branding", label: "Branding & Signatures" },
  { id: "campaigns", label: "Campaigns" },
  { id: "certificates", label: "Certificates" },
  { id: "general", label: "General" },
];

export function R2AssetVaultModal({
  isOpen,
  onClose,
  onSelect,
  defaultFolder = "all",
  uploadFolder = "branding",
  kind = "image",
  title = "Dexta R2 Storage & Media Vault",
  description = "Pick a previously uploaded asset from Cloudflare R2 or upload a new file once to reuse everywhere.",
  accept = "image/png,image/jpeg,image/webp,image/gif",
}: R2AssetVaultModalProps) {
  const [assets, setAssets] = React.useState<VaultAssetItem[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isUploading, setIsUploading] = React.useState(false);
  const [folder, setFolder] = React.useState(defaultFolder);
  const [search, setSearch] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const loadAssets = React.useCallback(async (targetFolder: string, q: string) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      params.set("folder", targetFolder);
      if (kind !== "all") params.set("kind", kind);
      if (q.trim()) params.set("search", q.trim());
      const res = await fetch(`/api/storage/assets?${params.toString()}`);
      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.includes("application/json")) {
        const data = await res.json();
        setAssets(data.assets || []);
      }
    } catch {
      setErrorMsg("Could not load assets from storage.");
    } finally {
      setIsLoading(false);
    }
  }, [kind]);

  React.useEffect(() => {
    if (isOpen) {
      setFolder(defaultFolder);
      loadAssets(defaultFolder, search);
    }
  }, [isOpen, defaultFolder, loadAssets, search]);

  const handleDirectUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", folder === "all" ? uploadFolder : folder);
      const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
      const data = await res.json();
      const url = data.url || data.asset?.url;
      if (!res.ok || !url) {
        throw new Error(data.error || "Upload failed");
      }
      const created: VaultAssetItem = data.asset || {
        id: url,
        url,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        folder: folder === "all" ? uploadFolder : folder,
      };
      setAssets((prev) => [created, ...prev]);
      onSelect(created);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} description={description} maxWidth="lg">
      <div className="space-y-4">
        {/* Search + Upload Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search R2 files by name..."
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#171821] pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
            />
          </div>
          <button
            type="button"
            onClick={() => loadAssets(folder, search)}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#ED2618] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Sync R2</span>
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#ED2618] hover:bg-[#d01f12] text-white px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors">
            {isUploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UploadCloud className="h-3.5 w-3.5" />
            )}
            <span>{isUploading ? "Uploading..." : "Upload to R2"}</span>
            <input
              type="file"
              accept={accept}
              disabled={isUploading}
              onChange={handleDirectUpload}
              className="sr-only"
            />
          </label>
        </div>

        {/* Folder Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {FOLDERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFolder(f.id);
                loadAssets(f.id, search);
              }}
              className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                folder === f.id
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                  : "bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <p className="text-xs font-semibold text-rose-600 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
            {errorMsg}
          </p>
        )}

        {isLoading ? (
          <div className="flex flex-col items-center justify-center p-10 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-[#ED2618] mb-2" />
            <p className="text-xs">Loading R2 storage assets...</p>
          </div>
        ) : assets.length === 0 ? (
          <div className="text-center p-8 border border-dashed border-slate-200 dark:border-white/10 rounded-xl">
            <FolderOpen className="h-8 w-8 text-slate-400 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              No storage assets found in this folder
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Click &ldquo;Upload to R2&rdquo; above to save a file for reuse across emails and certificates.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[360px] overflow-y-auto pr-1">
            {assets.map((asset) => {
              const isPdf =
                asset.mimeType === "application/pdf" ||
                asset.fileName.toLowerCase().endsWith(".pdf");
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => onSelect(asset)}
                  className="group relative rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden bg-slate-50 dark:bg-white/[0.02] text-left hover:border-[#ED2618] transition-all cursor-pointer"
                >
                  <div className="aspect-video bg-slate-900 overflow-hidden flex items-center justify-center">
                    {isPdf ? (
                      <div className="flex flex-col items-center gap-1 text-slate-300">
                        <FileText className="h-7 w-7 text-[#ED2618]" />
                        <span className="text-[10px] font-bold uppercase tracking-wider">PDF</span>
                      </div>
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={asset.url}
                        alt={asset.fileName}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    )}
                  </div>
                  <div className="p-2">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {asset.fileName}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {(asset.fileSize / 1024).toFixed(0)} KB &bull; {asset.folder}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}

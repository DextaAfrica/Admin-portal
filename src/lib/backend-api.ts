import { SignJWT } from "jose";

export const BACKEND_API_URL =
  process.env.BACKEND_API_URL || "http://localhost:8080";

const BACKEND_JWT_SECRET =
  process.env.BACKEND_JWT_SECRET ||
  process.env.JWT_SECRET ||
  "";

export async function generateBackendAdminToken(
  adminId: string = "admin-system",
  email: string = process.env.BACKEND_ADMIN_EMAIL ||
    process.env.INITIAL_ADMIN_EMAIL ||
    "admin@dextaafrica.com"
): Promise<string> {
  if (BACKEND_JWT_SECRET.length < 32) {
    throw new Error(
      "BACKEND_JWT_SECRET (at least 32 characters) is required for Go Backend authentication."
    );
  }
  const portalMode = (process.env.PORTAL_MODE || "unified").trim();
  const modulesRaw =
    process.env.BACKEND_SERVICE_MODULES ||
    (portalMode === "ops"
      ? process.env.OPS_BACKEND_SERVICE_MODULES
      : portalMode === "admin"
      ? process.env.ADMIN_BACKEND_SERVICE_MODULES
      : "") ||
    "content,operations,approvals,hr,visitors,certificates,users,audit,it,storage,systems";
  const modules = modulesRaw
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  const secret = new TextEncoder().encode(BACKEND_JWT_SECRET);
  return new SignJWT({
    admin_id: adminId,
    email: email,
    role: "PORTAL_SERVICE",
    portal_mode: portalMode,
    modules,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer("dexta-backend")
    .setSubject(adminId)
    .setExpirationTime("24h")
    .sign(secret);
}

export interface PaginatedMeta {
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginatedMeta;
}

export interface Development {
  id: string;
  slug: string;
  name: string;
  summary: string;
  body: Record<string, any>;
  heroImageUrl: string;
  gallery: Array<{ url: string; alt: string }>;
  location: string;
  status: "planning" | "under_construction" | "completed";
  featured: boolean;
  seoTitle: string;
  seoDescription: string;
  published: boolean;
  publishedAt?: string;
  displayOrder: number;
  updatedAt: string;
}

export interface Enquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  sourcePage: string;
  status: "new" | "in_progress" | "resolved" | "archived";
  createdAt: string;
}

export interface ContentPage {
  key: string;
  title: string;
  content: Record<string, any>;
  seoTitle: string;
  seoDescription: string;
  published: boolean;
  updatedAt: string;
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: Record<string, any>;
  coverImageUrl: string;
  author: string;
  category: string;
  seoTitle: string;
  seoDescription: string;
  published: boolean;
  publishedAt?: string;
  updatedAt: string;
}

export interface CareerListing {
  id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  type: string;
  summary: string;
  description: Record<string, any>;
  requirements: string[];
  benefits: string[];
  status: "open" | "closed";
  published: boolean;
  updatedAt: string;
}

export interface Subscriber {
  email: string;
  status: string;
  subscribedAt: string;
}

interface FetchOptions extends RequestInit {
  adminId?: string;
  adminEmail?: string;
  timeoutMs?: number;
}

async function backendFetch<T>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  const { adminId, adminEmail, timeoutMs = 10000, ...customInit } = options;
  const token = await generateBackendAdminToken(adminId, adminEmail);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers = new Headers(customInit.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (adminEmail && !headers.has("X-Admin-Email")) {
    headers.set("X-Admin-Email", adminEmail);
  }
  const method = (customInit.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (
      (method === "POST" || method === "PUT" || method === "PATCH") &&
      !headers.has("Idempotency-Key") &&
      typeof crypto !== "undefined" &&
      typeof crypto.randomUUID === "function"
    ) {
      headers.set("Idempotency-Key", crypto.randomUUID());
    }
  }

  const url = `${BACKEND_API_URL}${path.startsWith("/") ? path : `/${path}`}`;

  try {
    const res = await fetch(url, {
      ...customInit,
      headers,
      signal: controller.signal,
      cache: "no-store",
    });

    clearTimeout(timer);

    if (res.status === 204) {
      return {} as T;
    }

    const json = await res.json();
    if (!res.ok) {
      const errorMsg =
        json.error?.message ||
        json.message ||
        `Backend request failed with status ${res.status}`;
      throw new Error(errorMsg);
    }

    return json as T;
  } catch (err: any) {
    clearTimeout(timer);
    if (err.name === "AbortError") {
      throw new Error(`Go Backend request timed out after ${timeoutMs}ms: ${path}`);
    }
    throw err;
  }
}

export const backendApi = {
  health: async (): Promise<{ status: "HEALTHY" | "DOWN"; latencyMs: number; details?: any }> => {
    const start = Date.now();
    try {
      const res = await fetch(`${BACKEND_API_URL}/healthz`, {
        cache: "no-store",
      });
      const latencyMs = Date.now() - start;
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return { status: "HEALTHY", latencyMs, details: data };
      }
      return { status: "DOWN", latencyMs };
    } catch {
      return { status: "DOWN", latencyMs: Date.now() - start };
    }
  },

  portfolio: {
    list: (params: { page?: number; perPage?: number } = {}) => {
      const sp = new URLSearchParams();
      if (params.page) sp.set("page", String(params.page));
      if (params.perPage) sp.set("perPage", String(params.perPage));
      const qs = sp.toString() ? `?${sp.toString()}` : "";
      return backendFetch<PaginatedResponse<Development>>(`/admin/portfolio${qs}`);
    },
    get: (id: string) => backendFetch<{ data: Development }>(`/admin/portfolio/${id}`),
    create: (data: Partial<Development>) =>
      backendFetch<{ data: Development }>("/admin/portfolio", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<Development>) =>
      backendFetch<{ data: Development }>(`/admin/portfolio/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      backendFetch<void>(`/admin/portfolio/${id}`, {
        method: "DELETE",
      }),
  },

  enquiries: {
    list: (params: { page?: number; perPage?: number } = {}) => {
      const sp = new URLSearchParams();
      if (params.page) sp.set("page", String(params.page));
      if (params.perPage) sp.set("perPage", String(params.perPage));
      const qs = sp.toString() ? `?${sp.toString()}` : "";
      return backendFetch<PaginatedResponse<Enquiry>>(`/admin/enquiries${qs}`);
    },
    get: (id: string) => backendFetch<{ data: Enquiry }>(`/admin/enquiries/${id}`),
    updateStatus: (id: string, status: "new" | "in_progress" | "resolved" | "archived") =>
      backendFetch<void>(`/admin/enquiries/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
  },

  content: {
    list: () => backendFetch<{ data: ContentPage[] }>("/admin/content"),
    get: (key: string) => backendFetch<{ data: ContentPage }>(`/admin/content/${key}`),
    save: (key: string, data: {
      title: string;
      content: Record<string, any>;
      seoTitle?: string;
      seoDescription?: string;
      published?: boolean;
    }) =>
      backendFetch<{ data: ContentPage }>(`/admin/content/${key}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
  },

  journal: {
    list: (params: { page?: number; perPage?: number } = {}) => {
      const sp = new URLSearchParams();
      if (params.page) sp.set("page", String(params.page));
      if (params.perPage) sp.set("perPage", String(params.perPage));
      const qs = sp.toString() ? `?${sp.toString()}` : "";
      return backendFetch<PaginatedResponse<Article>>(`/admin/journal${qs}`);
    },
    get: (id: string) => backendFetch<{ data: Article }>(`/admin/journal/${id}`),
    create: (data: Partial<Article>) =>
      backendFetch<{ data: Article }>("/admin/journal", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<Article>) =>
      backendFetch<{ data: Article }>(`/admin/journal/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      backendFetch<void>(`/admin/journal/${id}`, {
        method: "DELETE",
      }),
  },

  careers: {
    list: (params: { page?: number; perPage?: number } = {}) => {
      const sp = new URLSearchParams();
      if (params.page) sp.set("page", String(params.page));
      if (params.perPage) sp.set("perPage", String(params.perPage));
      const qs = sp.toString() ? `?${sp.toString()}` : "";
      return backendFetch<PaginatedResponse<CareerListing>>(`/admin/careers/listings${qs}`);
    },
    get: (id: string) => backendFetch<{ data: CareerListing }>(`/admin/careers/listings/${id}`),
    create: (data: Partial<CareerListing>) =>
      backendFetch<{ data: CareerListing }>("/admin/careers/listings", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<CareerListing>) =>
      backendFetch<{ data: CareerListing }>(`/admin/careers/listings/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      backendFetch<void>(`/admin/careers/listings/${id}`, {
        method: "DELETE",
      }),
  },

  newsletter: {
    subscribers: (params: { page?: number; perPage?: number } = {}) => {
      const sp = new URLSearchParams();
      if (params.page) sp.set("page", String(params.page));
      if (params.perPage) sp.set("perPage", String(params.perPage));
      const qs = sp.toString() ? `?${sp.toString()}` : "";
      return backendFetch<PaginatedResponse<Subscriber>>(`/admin/newsletter/subscribers${qs}`);
    },
  },

  users: {
    syncUser: async (userData: {
      id: string;
      email: string;
      fullName: string;
      role: string;
      department?: string;
      jobTitle?: string;
      phone?: string;
      status?: string;
      primaryWorkspace?: string;
      positionTier?: string;
      roleBlueprint?: string;
      permissionsJson?: string;
      assignedModules?: string;
      activationKey?: string | null;
      createdAt?: string | Date;
    }): Promise<{ success: boolean; synced: boolean; error?: string }> => {
      try {
        await backendFetch<{ success: boolean }>("/admin/users/sync", {
          method: "POST",
          body: JSON.stringify(userData),
          timeoutMs: 4000,
        });
        return { success: true, synced: true };
      } catch (err: any) {
        try {
          await backendFetch<{ success: boolean }>("/admin/users", {
            method: "POST",
            body: JSON.stringify(userData),
            timeoutMs: 4000,
          });
          return { success: true, synced: true };
        } catch (innerErr: any) {
          console.warn(
            `[Backend Integration] User sync deferred (Backend service may be starting or offline):`,
            innerErr?.message || innerErr
          );
          return { success: true, synced: false, error: innerErr?.message };
        }
      }
    },
    list: (params: { page?: number; perPage?: number } = {}) => {
      const sp = new URLSearchParams();
      if (params.page) sp.set("page", String(params.page));
      if (params.perPage) sp.set("perPage", String(params.perPage));
      const qs = sp.toString() ? `?${sp.toString()}` : "";
      return backendFetch<PaginatedResponse<any>>(`/admin/users${qs}`);
    },
  },

  audit: {
    record: async (eventData: {
      actorId?: string | null;
      actorEmail?: string | null;
      action: string;
      entity: string;
      entityId?: string | null;
      ipAddress?: string | null;
      userAgent?: string | null;
      metadata?: Record<string, unknown> | null;
    }): Promise<{ success: boolean; synced: boolean; error?: string }> => {
      try {
        await backendFetch<{ success: boolean }>("/admin/audit-logs", {
          method: "POST",
          body: JSON.stringify({
            ...eventData,
            timestamp: new Date().toISOString(),
          }),
          timeoutMs: 3000,
        });
        return { success: true, synced: true };
      } catch (err: any) {
        return { success: false, synced: false, error: err?.message };
      }
    },
  },

  visitors: {
    checkIn: (payload: Record<string, any>) =>
      backendFetch<{ data: any }>("/visitors/check-in", {
        method: "POST",
        body: JSON.stringify(payload),
        timeoutMs: 6000,
      }),
    getByPassCode: (passCode: string) =>
      backendFetch<{ data: any }>(`/visitors/pass/${encodeURIComponent(passCode)}`, {
        timeoutMs: 5000,
      }),
    selfCheckOut: (identifier: string) =>
      backendFetch<{ data: any }>("/visitors/check-out", {
        method: "POST",
        body: JSON.stringify({ identifier }),
        timeoutMs: 6000,
      }),
    list: (params: Record<string, string | number | undefined> = {}) => {
      const sp = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== "") sp.set(k, String(v));
      });
      const qs = sp.toString() ? `?${sp.toString()}` : "";
      return backendFetch<PaginatedResponse<any>>(`/admin/visitors${qs}`, {
        timeoutMs: 6000,
      });
    },
    adminCheckOut: (id: string, adminEmail?: string) =>
      backendFetch<{ data: any }>(`/admin/visitors/${encodeURIComponent(id)}/check-out`, {
        method: "PATCH",
        adminEmail,
        timeoutMs: 6000,
      }),
    delete: (id: string, adminEmail?: string) =>
      backendFetch<void>(`/admin/visitors/${encodeURIComponent(id)}`, {
        method: "DELETE",
        adminEmail,
        timeoutMs: 6000,
      }),
    analytics: () =>
      backendFetch<{ data: any }>("/admin/visitors/analytics", {
        timeoutMs: 6000,
      }),
    getReportSchedule: () =>
      backendFetch<{ data: any }>("/admin/visitors/report-schedule", {
        timeoutMs: 5000,
      }),
    updateReportSchedule: (payload: Record<string, any>, adminEmail?: string) =>
      backendFetch<{ data: any }>("/admin/visitors/report-schedule", {
        method: "PUT",
        body: JSON.stringify(payload),
        adminEmail,
        timeoutMs: 6000,
      }),
    triggerReport: (adminEmail?: string) =>
      backendFetch<{ data: any }>("/admin/visitors/report-schedule/trigger", {
        method: "POST",
        adminEmail,
        timeoutMs: 10000,
      }),
    listReportDeliveries: (params: { page?: number; perPage?: number } = {}) => {
      const sp = new URLSearchParams();
      if (params.page) sp.set("page", String(params.page));
      if (params.perPage) sp.set("perPage", String(params.perPage));
      const qs = sp.toString() ? `?${sp.toString()}` : "";
      return backendFetch<PaginatedResponse<any>>(`/admin/visitors/report-deliveries${qs}`, {
        timeoutMs: 6000,
      });
    },
  },

  forms: {
    create: (payload: Record<string, any>, adminId?: string, adminEmail?: string) =>
      backendFetch<{ data: any }>("/admin/forms", {
        method: "POST",
        body: JSON.stringify(payload),
        adminId,
        adminEmail,
        timeoutMs: 5000,
      }),
    update: (id: string, payload: Record<string, any>, adminId?: string, adminEmail?: string) =>
      backendFetch<{ data: any }>(`/admin/forms/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(payload),
        adminId,
        adminEmail,
        timeoutMs: 5000,
      }),
    delete: (id: string, adminId?: string, adminEmail?: string) =>
      backendFetch<void>(`/admin/forms/${encodeURIComponent(id)}`, {
        method: "DELETE",
        adminId,
        adminEmail,
        timeoutMs: 5000,
      }),
    submitPublic: (slug: string, payload: Record<string, any>) =>
      backendFetch<{ data: any }>(`/forms/${encodeURIComponent(slug)}/submit`, {
        method: "POST",
        body: JSON.stringify(payload),
        timeoutMs: 5000,
      }),
  },

  hr: {
    syncEmployee: (payload: Record<string, any>, adminEmail?: string) =>
      backendFetch<{ data: any }>("/admin/hr/employees/sync", {
        method: "POST",
        body: JSON.stringify(payload),
        adminEmail,
        timeoutMs: 5000,
      }),
    listEmployees: (params: { department?: string; status?: string; search?: string } = {}) => {
      const sp = new URLSearchParams();
      if (params.department) sp.set("department", params.department);
      if (params.status) sp.set("status", params.status);
      if (params.search) sp.set("search", params.search);
      const qs = sp.toString() ? `?${sp.toString()}` : "";
      return backendFetch<{ data: any[] }>(`/admin/hr/employees${qs}`, {
        timeoutMs: 5000,
      });
    },
    analytics: () =>
      backendFetch<{ data: any }>("/admin/hr/analytics", {
        timeoutMs: 5000,
      }),
  },

  certificates: {
    listTemplates: () =>
      backendFetch<{ data: any[] }>("/admin/certificates/templates", {
        timeoutMs: 5000,
      }),
    upsertTemplate: (payload: Record<string, any>, adminEmail?: string) =>
      backendFetch<{ data: any }>("/admin/certificates/templates", {
        method: "POST",
        body: JSON.stringify(payload),
        adminEmail,
        timeoutMs: 5000,
      }),
    deleteTemplate: (id: string, adminEmail?: string) =>
      backendFetch<void>(`/admin/certificates/templates/${encodeURIComponent(id)}`, {
        method: "DELETE",
        adminEmail,
        timeoutMs: 5000,
      }),
    syncBatch: (payload: Record<string, any>, adminEmail?: string) =>
      backendFetch<{ data: any }>("/admin/certificates/batches/sync", {
        method: "POST",
        body: JSON.stringify(payload),
        adminEmail,
        timeoutMs: 8000,
      }),
    verify: (code: string) =>
      backendFetch<{ data: any }>(`/certificates/verify/${encodeURIComponent(code)}`, {
        timeoutMs: 5000,
      }),
  },

  it: {
    syncCredentialRequest: (payload: Record<string, any>, adminEmail?: string) =>
      backendFetch<{ data: any }>("/admin/it/credentials/sync", {
        method: "POST",
        body: JSON.stringify(payload),
        adminEmail,
        timeoutMs: 5000,
      }),
    syncSecurityAlert: (payload: Record<string, any>, adminEmail?: string) =>
      backendFetch<{ data: any }>("/admin/it/alerts/sync", {
        method: "POST",
        body: JSON.stringify(payload),
        adminEmail,
        timeoutMs: 5000,
      }),
  },

  campaigns: {
    queue: (
      payload: {
        title: string;
        subject: string;
        contentHtml: string;
        recipients: Array<{ email: string; fullName?: string }>;
      },
      adminEmail?: string
    ) =>
      backendFetch<{ success: boolean; campaign: any }>("/admin/campaigns", {
        method: "POST",
        body: JSON.stringify(payload),
        adminEmail,
        timeoutMs: 10000,
      }),
    activeTasks: () =>
      backendFetch<{ tasks: any[] }>("/admin/campaigns/active-tasks", {
        timeoutMs: 5000,
      }),
    get: (id: string) =>
      backendFetch<{ campaign: any }>(`/admin/campaigns/${encodeURIComponent(id)}`, {
        timeoutMs: 5000,
      }),
    pause: (id: string, adminEmail?: string) =>
      backendFetch<{ success: boolean; campaign: any }>(
        `/admin/campaigns/${encodeURIComponent(id)}/pause`,
        {
          method: "POST",
          adminEmail,
          timeoutMs: 5000,
        }
      ),
    resume: (id: string, adminEmail?: string) =>
      backendFetch<{ success: boolean; campaign: any }>(
        `/admin/campaigns/${encodeURIComponent(id)}/resume`,
        {
          method: "POST",
          adminEmail,
          timeoutMs: 5000,
        }
      ),
    cancel: (id: string, adminEmail?: string) =>
      backendFetch<{ success: boolean; campaign: any }>(
        `/admin/campaigns/${encodeURIComponent(id)}/cancel`,
        {
          method: "POST",
          adminEmail,
          timeoutMs: 5000,
        }
      ),
  },
};


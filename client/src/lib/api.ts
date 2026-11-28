import type {
  AuthStatus,
  BriefingReminders,
  CalendarEvent,
  Contract,
  ContractStatus,
  ContractTerms,
  DocType,
  DocumentSummary,
  Script,
  ScriptDraft,
  ScriptStatus,
  Settings,
  Trend,
} from "@/lib/types";

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

// `status` is the HTTP status of a failed request (absent if the server couldn't
// be reached) — lets a caller treat a 409 differently from a passing failure.
export type ApiResponse<T> = { success: true; data: T } | { success: false; error: string; status?: number };

// Set once by App.tsx so an expired/invalid session (any 401 from a gated
// route) can flip the app back to the login page, instead of every panel
// just showing its own generic "couldn't load" fallback with no way back.
// A 401 from /api/auth/login itself (a wrong password) also calls this
// harmlessly — the app is already showing LoginPage at that point, so
// re-confirming "unauthenticated" is a no-op, not a behavior change.
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

async function request<T>(path: string, init?: RequestInit): Promise<ApiResponse<T>> {
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
    if (res.status === 401) unauthorizedHandler?.();
    // res.json() returns `any`; the assertion is unavoidable here — every route
    // returns the same { success, data? | error? } wrapper validated by zod server-side.
    const body = (await res.json()) as ApiResponse<T>;
    return body.success ? body : { ...body, status: res.status };
  } catch (error) {
    console.error("[lib/api]", error);
    return { success: false, error: "Couldn't reach the server — try again in a moment." };
  }
}

export async function getAuthStatus(): Promise<ApiResponse<AuthStatus>> {
  return request("/api/auth/status");
}

export async function login(password: string): Promise<ApiResponse<AuthStatus>> {
  return request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

export async function logout(): Promise<ApiResponse<AuthStatus>> {
  return request("/api/auth/logout", { method: "POST" });
}

export async function sendChatMessage(text: string): Promise<ApiResponse<{ response: string }>> {
  return request("/api/chat", {
    method: "POST",
    body: JSON.stringify({ text }),
  });
}

export async function getTrends(): Promise<ApiResponse<Trend[]>> {
  return request("/api/trends");
}

export async function getScripts(): Promise<ApiResponse<Script[]>> {
  return request("/api/scripts");
}

export async function setScriptStatus(id: string, status: ScriptStatus): Promise<ApiResponse<Script>> {
  return request(`/api/scripts/${id}/status`, {
    method: "POST",
    body: JSON.stringify({ status }),
  });
}

export async function reviseScript(
  id: string,
  currentDraft: ScriptDraft,
  instruction: string
): Promise<ApiResponse<ScriptDraft>> {
  return request(`/api/scripts/${id}/revise`, {
    method: "POST",
    body: JSON.stringify({ currentDraft, instruction }),
  });
}

// `version` is the one the editor opened on; the server answers 409 if it's stale.
export async function saveScript(id: string, draft: ScriptDraft, version: number): Promise<ApiResponse<Script>> {
  return request(`/api/scripts/${id}`, {
    method: "PUT",
    body: JSON.stringify({ version, draft }),
  });
}

export async function getCalendarEvents(): Promise<ApiResponse<CalendarEvent[]>> {
  return request("/api/calendar");
}

export async function confirmCalendarEvent(eventId: string): Promise<ApiResponse<CalendarEvent>> {
  return request("/api/calendar/confirm", {
    method: "POST",
    body: JSON.stringify({ eventId }),
  });
}

export async function discardCalendarEvent(eventId: string): Promise<ApiResponse<null>> {
  return request("/api/calendar/discard", {
    method: "POST",
    body: JSON.stringify({ eventId }),
  });
}

export async function getContracts(): Promise<ApiResponse<Contract[]>> {
  return request("/api/contracts");
}

export async function setContractStatus(id: string, status: ContractStatus): Promise<ApiResponse<Contract>> {
  return request(`/api/contracts/${id}/status`, {
    method: "POST",
    body: JSON.stringify({ status }),
  });
}

// Terms only — never renders a PDF. See generateContractPdf for that. Both take
// the version the caller is looking at; the server answers 409 if it's stale.
export async function saveContractTerms(
  id: string,
  terms: ContractTerms,
  version: number
): Promise<ApiResponse<Contract>> {
  return request(`/api/contracts/${id}`, {
    method: "PUT",
    body: JSON.stringify({ version, terms }),
  });
}

export async function generateContractPdf(id: string, version: number): Promise<ApiResponse<Contract>> {
  return request(`/api/contracts/${id}/pdf`, { method: "POST", body: JSON.stringify({ version }) });
}

export async function getDocuments(): Promise<ApiResponse<DocumentSummary[]>> {
  return request("/api/documents");
}

// Not routed through request() — a multipart body needs fetch to set its own
// Content-Type (with the boundary), which request()'s hardcoded
// "application/json" header would clobber.
export async function uploadDocument(
  file: File,
  docType: DocType
): Promise<ApiResponse<{ source: string; chunk_count: number }>> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("doc_type", docType);

  try {
    const res = await fetch(`${API_BASE_URL}/api/documents/upload`, { method: "POST", body: formData });
    if (res.status === 401) unauthorizedHandler?.();
    return (await res.json()) as ApiResponse<{ source: string; chunk_count: number }>;
  } catch (error) {
    console.error("[lib/api]", error);
    return { success: false, error: "Couldn't reach the server — try again in a moment." };
  }
}

export async function deleteDocument(source: string): Promise<ApiResponse<{ deletedCount: number }>> {
  return request(`/api/documents/${encodeURIComponent(source)}`, { method: "DELETE" });
}

export async function getSettings(): Promise<ApiResponse<Settings>> {
  return request("/api/settings");
}

export async function updateSettings(briefingTime: string, reminders: BriefingReminders): Promise<ApiResponse<Settings>> {
  return request("/api/settings", {
    method: "POST",
    body: JSON.stringify({ briefingTime, reminders }),
  });
}

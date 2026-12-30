import type {
  Incident,
  IncidentFilters,
  IncidentInput,
  IncidentListResponse,
  IncidentUpdate
} from "../types";

export class ApiError extends Error {}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${import.meta.env.VITE_API_BASE_URL ?? ""}/api${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });

  let payload: unknown;
  if (response.status !== 204) {
    try {
      payload = await response.json();
    } catch {
      throw new ApiError("The server returned an unreadable response.");
    }
  }

  if (!response.ok) {
    const message = typeof payload === "object" && payload !== null
      && "error" in payload && typeof payload.error === "object" && payload.error !== null
      && "message" in payload.error && typeof payload.error.message === "string"
      ? payload.error.message
      : `Request failed (${response.status}).`;
    throw new ApiError(message);
  }

  return payload as T;
}

export function listIncidents(filters: IncidentFilters, signal?: AbortSignal): Promise<IncidentListResponse> {
  const query = new URLSearchParams();
  if (filters.severity) query.set("severity", filters.severity);
  if (filters.status) query.set("status", filters.status);
  const suffix = query.size ? `?${query.toString()}` : "";
  return request<IncidentListResponse>(`/incidents${suffix}`, { signal });
}

export function createIncident(input: IncidentInput): Promise<Incident> {
  return request<Incident>("/incidents", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function updateIncident(id: string, input: IncidentUpdate): Promise<Incident> {
  return request<Incident>(`/incidents/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input)
  });
}

export function deleteIncident(id: string): Promise<void> {
  return request<void>(`/incidents/${encodeURIComponent(id)}`, { method: "DELETE" });
}

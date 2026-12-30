export const severities = ["Low", "Medium", "High"] as const;
export const statuses = ["Open", "In Progress", "Resolved"] as const;

export type Severity = (typeof severities)[number];
export type IncidentStatus = (typeof statuses)[number];

export interface Incident {
  id: string;
  intersectionName: string;
  description: string;
  severity: Severity;
  status: IncidentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentListResponse {
  incidents: Incident[];
  unresolvedCount: number;
}

export interface IncidentInput {
  intersectionName: string;
  description: string;
  severity: Severity;
}

export type IncidentUpdate = Partial<IncidentInput> & { status?: IncidentStatus };

export interface IncidentFilters {
  severity: Severity | "";
  status: IncidentStatus | "";
}

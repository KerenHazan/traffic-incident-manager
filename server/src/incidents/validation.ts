import { z } from "zod";
import { severities, statuses } from "./types.js";

const intersectionName = z.string().trim().min(1).max(120);
const description = z.string().trim().min(1).max(1000);
const severity = z.enum(severities);
const status = z.enum(statuses);

export const createIncidentSchema = z.object({
  intersectionName,
  description,
  severity
}).strict();

export const updateIncidentSchema = z.object({
  intersectionName: intersectionName.optional(),
  description: description.optional(),
  severity: severity.optional(),
  status: status.optional()
}).strict().refine((value) => Object.keys(value).length > 0);

export const incidentFilterSchema = z.object({
  severity: severity.optional(),
  status: status.optional()
}).strict();

export const incidentIdSchema = z.string().uuid();

export type CreateIncidentInput = z.infer<typeof createIncidentSchema>;
export type UpdateIncidentInput = z.infer<typeof updateIncidentSchema>;
export type IncidentFilters = z.infer<typeof incidentFilterSchema>;

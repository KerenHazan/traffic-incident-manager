import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type { Incident } from "./types.js";
import type { CreateIncidentInput, IncidentFilters, UpdateIncidentInput } from "./validation.js";

interface IncidentRow {
  id: string;
  intersection_name: string;
  description: string;
  severity: Incident["severity"];
  status: Incident["status"];
  created_at: string;
  updated_at: string;
}

function toIncident(row: IncidentRow): Incident {
  return {
    id: row.id,
    intersectionName: row.intersection_name,
    description: row.description,
    severity: row.severity,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export class IncidentRepository {
  constructor(private readonly database: Database.Database) {}

  list(filters: IncidentFilters): Incident[] {
    const conditions: string[] = [];
    const values: string[] = [];

    if (filters.severity) {
      conditions.push("severity = ?");
      values.push(filters.severity);
    }
    if (filters.status) {
      conditions.push("status = ?");
      values.push(filters.status);
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = this.database.prepare(
      `SELECT * FROM incidents ${where} ORDER BY created_at DESC, id ASC`
    ).all(...values) as IncidentRow[];
    return rows.map(toIncident);
  }

  create(input: CreateIncidentInput): Incident {
    const now = new Date().toISOString();
    const row = this.database.prepare(`
      INSERT INTO incidents (id, intersection_name, description, severity, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'Open', ?, ?)
      RETURNING *
    `).get(randomUUID(), input.intersectionName, input.description, input.severity, now, now) as IncidentRow;
    return toIncident(row);
  }

  update(id: string, input: UpdateIncidentInput): Incident | undefined {
    const columns: Record<keyof UpdateIncidentInput, string> = {
      intersectionName: "intersection_name",
      description: "description",
      severity: "severity",
      status: "status"
    };
    const assignments: string[] = [];
    const values: unknown[] = [];

    for (const [key, value] of Object.entries(input) as [keyof UpdateIncidentInput, string][]) {
      assignments.push(`${columns[key]} = ?`);
      values.push(value);
    }

    assignments.push("updated_at = ?");
    values.push(new Date().toISOString(), id);
    const row = this.database.prepare(
      `UPDATE incidents SET ${assignments.join(", ")} WHERE id = ? RETURNING *`
    ).get(...values) as IncidentRow | undefined;
    return row ? toIncident(row) : undefined;
  }

  delete(id: string): boolean {
    return this.database.prepare("DELETE FROM incidents WHERE id = ?").run(id).changes === 1;
  }

  countUnresolved(): number {
    const result = this.database.prepare(
      "SELECT COUNT(*) AS count FROM incidents WHERE status != 'Resolved'"
    ).get() as { count: number };
    return result.count;
  }
}

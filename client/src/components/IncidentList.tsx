import { useState } from "react";
import type { Incident, IncidentStatus, IncidentUpdate } from "../types";

interface IncidentListProps {
  incidents: Incident[];
  pendingIds: ReadonlySet<string>;
  hasFilters: boolean;
  onEdit: (incident: Incident) => void;
  onUpdate: (id: string, input: IncidentUpdate) => void;
  onDelete: (id: string) => void;
}

function formatTimestamp(timestamp: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(timestamp));
}

export function IncidentList({
  incidents,
  pendingIds,
  hasFilters,
  onEdit,
  onUpdate,
  onDelete
}: IncidentListProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  if (incidents.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-mark" aria-hidden="true">+</span>
        <h3>{hasFilters ? "No matching incidents" : "No incidents reported"}</h3>
        <p>{hasFilters ? "Try changing or clearing your filters." : "New reports will appear here for your team to act on."}</p>
      </div>
    );
  }

  return (
    <div className="incident-list" aria-label="Traffic incidents">
      {incidents.map((incident) => {
        const pending = pendingIds.has(`incident:${incident.id}`);
        return (
          <article className="incident-card" key={incident.id}>
            <div className="incident-main">
              <div className="incident-title-row">
                <h3>{incident.intersectionName}</h3>
                <span className={`severity-badge severity-${incident.severity.toLowerCase()}`}>
                  <span className="severity-dot" aria-hidden="true" />
                  {incident.severity}
                </span>
              </div>
              <p className="incident-description">{incident.description}</p>
              <p className="incident-updated">Reported {formatTimestamp(incident.createdAt)}</p>
            </div>
            <div className="incident-actions">
              {deletingId === incident.id ? (
                <div className="delete-confirmation" role="group" aria-label={`Confirm delete ${incident.intersectionName}`}>
                  <span>Delete this report?</span>
                  <button className="text-button danger-text" type="button" onClick={() => onDelete(incident.id)} disabled={pending}>
                    Delete
                  </button>
                  <button className="text-button" type="button" onClick={() => setDeletingId(null)} disabled={pending}>
                    Keep
                  </button>
                </div>
              ) : (
                <>
                  <label className="status-control">
                    <span className="sr-only">Status for {incident.intersectionName}</span>
                    <select
                      aria-label={`Status for ${incident.intersectionName}`}
                      className={`status-select status-${incident.status.toLowerCase().replace(" ", "-")}`}
                      value={incident.status}
                      disabled={pending}
                      onChange={(event) => onUpdate(incident.id, { status: event.target.value as IncidentStatus })}
                    >
                      <option>Open</option>
                      <option>In Progress</option>
                      <option>Resolved</option>
                    </select>
                  </label>
                  <button className="text-button" type="button" onClick={() => onEdit(incident)} disabled={pending}>
                    Edit
                  </button>
                  <button className="text-button danger-text" type="button" onClick={() => setDeletingId(incident.id)} disabled={pending}>
                    Delete
                  </button>
                </>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

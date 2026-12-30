import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  createIncident,
  deleteIncident,
  listIncidents,
  updateIncident
} from "./api/incidents";
import { IncidentFilters } from "./components/IncidentFilters";
import { IncidentForm } from "./components/IncidentForm";
import { IncidentList } from "./components/IncidentList";
import type { Incident, IncidentFilters as Filters, IncidentInput, IncidentUpdate } from "./types";

const emptyFilters: Filters = { severity: "", status: "" };

export default function App() {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [unresolvedCount, setUnresolvedCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pending, setPending] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingIncident, setEditingIncident] = useState<Incident | null>(null);
  const [error, setError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const requestVersion = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const mutationLock = useRef(false);

  const refresh = useCallback(async (nextFilters: Filters = filters, initial = false) => {
    const currentVersion = ++requestVersion.current;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setError("");
    setIsLoading(initial);
    setIsRefreshing(!initial);

    try {
      const response = await listIncidents(nextFilters, controller.signal);
      if (currentVersion === requestVersion.current) {
        setIncidents(response.incidents);
        setUnresolvedCount(response.unresolvedCount);
      }
    } catch (requestError) {
      if (controller.signal.aborted || currentVersion !== requestVersion.current) return;
      setError(requestError instanceof ApiError ? requestError.message : "Could not load incidents. Check your connection and try again.");
    } finally {
      if (currentVersion === requestVersion.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [filters]);

  useEffect(() => {
    void refresh(filters, incidents.length === 0 && reloadVersion === 0);
    return () => {
      requestVersion.current += 1;
      activeRequest.current?.abort();
    };
  }, [filters, reloadVersion, refresh]);

  async function runMutation(action: () => Promise<unknown>) {
    if (mutationLock.current) return;
    mutationLock.current = true;
    setPending(true);
    setError("");
    try {
      await action();
      setShowForm(false);
      setEditingIncident(null);
      setReloadVersion((version) => version + 1);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "The action could not be completed. Please try again.");
    } finally {
      mutationLock.current = false;
      setPending(false);
    }
  }

  function saveIncident(value: IncidentInput) {
    return runMutation(() => editingIncident
      ? updateIncident(editingIncident.id, value)
      : createIncident(value));
  }

  function changeIncident(id: string, value: IncidentUpdate) {
    return runMutation(() => updateIncident(id, value));
  }

  function removeIncident(id: string) {
    return runMutation(() => deleteIncident(id));
  }

  function startEditing(incident: Incident) {
    setEditingIncident(incident);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeForm() {
    setShowForm(false);
    setEditingIncident(null);
  }

  const hasFilters = Boolean(filters.severity || filters.status);

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Traffic operations home">
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>TRAFFIC<span className="brand-light">OPS</span></span>
        </a>
        <span className="topbar-label">INTERSECTION MONITORING</span>
        <span className="connection-indicator"><span /> LIVE OPERATIONS</span>
      </header>

      <div className="content">
        <section className="page-heading">
          <div>
            <p className="eyebrow">OPERATIONS CENTER <span className="eyebrow-divider">/</span> INCIDENTS</p>
            <h1>Traffic incidents</h1>
            <p className="page-subtitle">Monitor and coordinate response across your intersections.</p>
          </div>
          {!showForm && (
            <button className="button button-primary report-button" type="button" onClick={() => setShowForm(true)}>
              <span aria-hidden="true">+</span> Report incident
            </button>
          )}
        </section>

        <section className="summary-card" aria-label="Incident summary">
          <div className="summary-symbol" aria-hidden="true">!</div>
          <div className="summary-copy">
            <span className="summary-label">UNRESOLVED INCIDENTS</span>
            <strong>{isLoading ? "—" : unresolvedCount}</strong>
            <span className="summary-caption">Requiring attention across all intersections</span>
          </div>
          <div className="summary-side">
            <span className="summary-side-label">CURRENT VIEW</span>
            <span className="summary-side-value">{incidents.length} <span>reported</span></span>
          </div>
        </section>

        {showForm && (
          <IncidentForm
            key={editingIncident?.id ?? "new"}
            initialValue={editingIncident ? {
              intersectionName: editingIncident.intersectionName,
              description: editingIncident.description,
              severity: editingIncident.severity
            } : undefined}
            isEditing={Boolean(editingIncident)}
            pending={pending}
            onCancel={closeForm}
            onSave={saveIncident}
          />
        )}

        <section className="incidents-section">
          <div className="section-heading">
            <div>
              <div className="section-title-row">
                <h2>Incident reports</h2>
                <span className="record-count">{incidents.length}</span>
              </div>
              <p>Review and update active traffic events.</p>
            </div>
            <IncidentFilters filters={filters} onChange={setFilters} />
          </div>

          {isRefreshing && <p className="refreshing" role="status">Updating incident list...</p>}
          {error && (
            <div className="error-banner" role="alert">
              <span>{error}</span>
              <button className="text-button" type="button" onClick={() => void refresh(filters)} disabled={pending}>
                Try again
              </button>
            </div>
          )}
          {isLoading ? (
            <div className="loading-state" role="status">
              <span className="spinner" aria-hidden="true" />
              <span>Loading incidents...</span>
            </div>
          ) : (
            <IncidentList
              incidents={incidents}
              pending={pending}
              hasFilters={hasFilters}
              onEdit={startEditing}
              onUpdate={changeIncident}
              onDelete={removeIncident}
            />
          )}
        </section>

        <footer className="page-footer">
          <span>Traffic Operations <span className="footer-dot">·</span> Incident response dashboard</span>
          <span>Data is saved automatically</span>
        </footer>
      </div>
    </main>
  );
}

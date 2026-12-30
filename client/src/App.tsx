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

function matchesFilters(incident: Incident, filters: Filters): boolean {
  return (!filters.severity || incident.severity === filters.severity)
    && (!filters.status || incident.status === filters.status);
}

function filtersEqual(first: Filters, second: Filters): boolean {
  return first.severity === second.severity && first.status === second.status;
}

function isUnresolved(incident: Incident): boolean {
  return incident.status !== "Resolved";
}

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
  const [errorSource, setErrorSource] = useState<"load" | "mutation" | null>(null);
  const requestVersion = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const mutationLock = useRef(false);
  const loadedFilters = useRef<Filters | null>(null);

  const refresh = useCallback(async (
    nextFilters: Filters = filters,
    initial = false
  ) => {
    const currentVersion = ++requestVersion.current;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setError("");
    setErrorSource(null);
    setIsLoading(initial);
    setIsRefreshing(!initial);

    try {
      const response = await listIncidents(nextFilters, controller.signal);
      if (currentVersion === requestVersion.current) {
        setIncidents(response.incidents);
        setUnresolvedCount(response.unresolvedCount);
        loadedFilters.current = nextFilters;
      }
    } catch (requestError) {
      if (controller.signal.aborted || currentVersion !== requestVersion.current) return;
      setError(requestError instanceof ApiError ? requestError.message : "Could not load incidents. Check your connection and try again.");
      setErrorSource("load");
    } finally {
      if (currentVersion === requestVersion.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [filters]);

  useEffect(() => {
    void refresh(filters, incidents.length === 0 && loadedFilters.current === null);
    return () => {
      requestVersion.current += 1;
      activeRequest.current?.abort();
    };
  }, [filters, refresh]);

  async function runMutation<Result>(
    action: () => Promise<Result>,
    onSuccess: (result: Result) => void
  ) {
    if (mutationLock.current) return;
    mutationLock.current = true;
    requestVersion.current += 1;
    activeRequest.current?.abort();
    activeRequest.current = null;
    setIsLoading(false);
    setIsRefreshing(false);
    setPending(true);
    setError("");
    setErrorSource(null);
    try {
      const result = await action();
      if (loadedFilters.current && filtersEqual(loadedFilters.current, filters)) {
        onSuccess(result);
      } else {
        void refresh(filters);
      }
      setShowForm(false);
      setEditingIncident(null);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "The action could not be completed. Please try again.");
      setErrorSource("mutation");
    } finally {
      mutationLock.current = false;
      setPending(false);
    }
  }

  function saveIncident(value: IncidentInput) {
    if (editingIncident) {
      const previous = editingIncident;
      return runMutation(
        () => updateIncident(previous.id, value),
        (updated) => {
          setIncidents((current) => {
            const remaining = current.filter((incident) => incident.id !== updated.id);
            return matchesFilters(updated, filters) ? [updated, ...remaining] : remaining;
          });
          setUnresolvedCount((count) => count + Number(isUnresolved(updated)) - Number(isUnresolved(previous)));
        }
      );
    }

    return runMutation(
      () => createIncident(value),
      (created) => {
        setIncidents((current) => matchesFilters(created, filters) ? [created, ...current] : current);
        setUnresolvedCount((count) => count + Number(isUnresolved(created)));
      }
    );
  }

  function changeIncident(id: string, value: IncidentUpdate) {
    const previous = incidents.find((incident) => incident.id === id);
    return runMutation(
      () => updateIncident(id, value),
      (updated) => {
        setIncidents((current) => {
          const remaining = current.filter((incident) => incident.id !== updated.id);
          return matchesFilters(updated, filters) ? [updated, ...remaining] : remaining;
        });
        if (previous) {
          setUnresolvedCount((count) => count + Number(isUnresolved(updated)) - Number(isUnresolved(previous)));
        }
      }
    );
  }

  function removeIncident(id: string) {
    const previous = incidents.find((incident) => incident.id === id);
    return runMutation(
      () => deleteIncident(id),
      () => {
        setIncidents((current) => current.filter((incident) => incident.id !== id));
        if (previous && isUnresolved(previous)) {
          setUnresolvedCount((count) => Math.max(0, count - 1));
        }
      }
    );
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

  function retryListLoad() {
    const initialLoad = incidents.length === 0 && loadedFilters.current === null;
    void refresh(filters, initialLoad);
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
        <span className="connection-indicator"><span /> OPERATIONS DASHBOARD</span>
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
            <IncidentFilters filters={filters} disabled={pending} onChange={setFilters} />
          </div>

          {pending && <p className="refreshing" role="status">Saving incident changes...</p>}
          {isRefreshing && <p className="refreshing" role="status">Updating incident list...</p>}
          {error && (
            <div className="error-banner" role="alert">
              <span>{error}</span>
              <button
                className="text-button"
                type="button"
                onClick={() => {
                  if (errorSource === "load") {
                    retryListLoad();
                  } else {
                    setError("");
                    setErrorSource(null);
                  }
                }}
                disabled={pending}
              >
                {errorSource === "load" ? "Try again" : "Dismiss"}
              </button>
            </div>
          )}
          {isLoading ? (
            <div className="loading-state" role="status">
              <span className="spinner" aria-hidden="true" />
              <span>Loading incidents...</span>
            </div>
          ) : errorSource === "load" && incidents.length === 0 ? (
            <div className="empty-state">
              <span className="empty-mark" aria-hidden="true">!</span>
              <h3>Incidents unavailable</h3>
              <p>The incident list could not be loaded. Use “Try again” above to retry.</p>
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

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

function isUnresolved(incident: Incident): boolean {
  return incident.status !== "Resolved";
}

export default function App() {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pendingMutationKeys, setPendingMutationKeys] = useState<ReadonlySet<string>>(new Set());
  const [showForm, setShowForm] = useState(false);
  const [editingIncident, setEditingIncident] = useState<Incident | null>(null);
  const [error, setError] = useState("");
  const [errorSource, setErrorSource] = useState<"load" | "mutation" | null>(null);
  const requestVersion = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const mutationLocks = useRef(new Set<string>());
  const loadedIncidents = useRef(false);
  const formSession = useRef(0);

  const refresh = useCallback(async (initial = false) => {
    const currentVersion = ++requestVersion.current;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setError("");
    setErrorSource(null);
    setIsLoading(initial);
    setIsRefreshing(!initial);

    try {
      const response = await listIncidents(emptyFilters, controller.signal);
      if (currentVersion === requestVersion.current) {
        setIncidents(response.incidents);
        loadedIncidents.current = true;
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
  }, []);

  useEffect(() => {
    void refresh(true);
    return () => {
      requestVersion.current += 1;
      activeRequest.current?.abort();
    };
  }, [refresh]);

  async function runMutation<Result>(
    key: string,
    action: () => Promise<Result>,
    onSuccess: (result: Result) => void
  ) {
    if (mutationLocks.current.has(key)) return;
    mutationLocks.current.add(key);
    setPendingMutationKeys((current) => new Set(current).add(key));
    setError("");
    setErrorSource(null);
    try {
      const result = await action();
      requestVersion.current += 1;
      activeRequest.current?.abort();
      activeRequest.current = null;
      setIsLoading(false);
      setIsRefreshing(false);
      onSuccess(result);
      if (!loadedIncidents.current) void refresh();
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "The action could not be completed. Please try again.");
      setErrorSource("mutation");
    } finally {
      mutationLocks.current.delete(key);
      setPendingMutationKeys((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }

  function saveIncident(value: IncidentInput) {
    const submittedSession = formSession.current;
    const closeSubmittedForm = () => {
      if (formSession.current === submittedSession) closeForm();
    };

    if (editingIncident) {
      const previous = editingIncident;
      return runMutation(
        `incident:${previous.id}`,
        () => updateIncident(previous.id, value),
        (updated) => {
          setIncidents((current) => [updated, ...current.filter((incident) => incident.id !== updated.id)]);
          closeSubmittedForm();
        }
      );
    }

    return runMutation(
      "create",
      () => createIncident(value),
      (created) => {
        setIncidents((current) => [created, ...current.filter((incident) => incident.id !== created.id)]);
        closeSubmittedForm();
      }
    );
  }

  function changeIncident(id: string, value: IncidentUpdate) {
    return runMutation(
      `incident:${id}`,
      () => updateIncident(id, value),
      (updated) => {
        setIncidents((current) => current.map((incident) => incident.id === updated.id ? updated : incident));
      }
    );
  }

  function removeIncident(id: string) {
    return runMutation(
      `incident:${id}`,
      () => deleteIncident(id),
      () => setIncidents((current) => current.filter((incident) => incident.id !== id))
    );
  }

  function startEditing(incident: Incident) {
    formSession.current += 1;
    setEditingIncident(incident);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startCreating() {
    formSession.current += 1;
    setEditingIncident(null);
    setShowForm(true);
  }

  function closeForm() {
    formSession.current += 1;
    setShowForm(false);
    setEditingIncident(null);
  }

  function retryListLoad() {
    void refresh(!loadedIncidents.current);
  }

  const hasFilters = Boolean(filters.severity || filters.status);
  const visibleIncidents = useMemo(
    () => incidents.filter((incident) => matchesFilters(incident, filters)),
    [incidents, filters]
  );
  const unresolvedCount = incidents.filter(isUnresolved).length;
  const hasPendingMutations = pendingMutationKeys.size > 0;
  const formMutationKey = editingIncident ? `incident:${editingIncident.id}` : "create";
  const formPending = pendingMutationKeys.has(formMutationKey);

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
            <button className="button button-primary report-button" type="button" onClick={startCreating}>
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
            <span className="summary-side-value">{visibleIncidents.length} <span>reported</span></span>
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
            pending={formPending}
            onCancel={closeForm}
            onSave={saveIncident}
          />
        )}

        <section className="incidents-section">
          <div className="section-heading">
            <div>
              <div className="section-title-row">
                <h2>Incident reports</h2>
                <span className="record-count">{visibleIncidents.length}</span>
              </div>
              <p>Review and update active traffic events.</p>
            </div>
            <IncidentFilters filters={filters} onChange={setFilters} />
          </div>

          {hasPendingMutations && <p className="refreshing" role="status">Saving incident changes...</p>}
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
                disabled={hasPendingMutations}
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
              incidents={visibleIncidents}
              pendingIds={pendingMutationKeys}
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

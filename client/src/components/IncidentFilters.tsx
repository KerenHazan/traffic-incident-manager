import { severities, statuses, type IncidentFilters as Filters } from "../types";

interface IncidentFiltersProps {
  filters: Filters;
  disabled: boolean;
  onChange: (filters: Filters) => void;
}

export function IncidentFilters({ filters, disabled, onChange }: IncidentFiltersProps) {
  const hasFilters = Boolean(filters.severity || filters.status);

  return (
    <div className="filters" aria-label="Filter incidents">
      <label>
        <span>Severity</span>
        <select
          aria-label="Filter by severity"
          value={filters.severity}
          disabled={disabled}
          onChange={(event) => onChange({ ...filters, severity: event.target.value as Filters["severity"] })}
        >
          <option value="">All severities</option>
          {severities.map((severity) => <option key={severity}>{severity}</option>)}
        </select>
      </label>
      <label>
        <span>Status</span>
        <select
          aria-label="Filter by status"
          value={filters.status}
          disabled={disabled}
          onChange={(event) => onChange({ ...filters, status: event.target.value as Filters["status"] })}
        >
          <option value="">All statuses</option>
          {statuses.map((status) => <option key={status}>{status}</option>)}
        </select>
      </label>
      {hasFilters && (
        <button className="text-button clear-filters" type="button" onClick={() => onChange({ severity: "", status: "" })} disabled={disabled}>
          Clear filters
        </button>
      )}
    </div>
  );
}

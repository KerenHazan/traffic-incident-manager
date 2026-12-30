import { useState, type FormEvent } from "react";
import type { IncidentInput, Severity } from "../types";

interface IncidentFormProps {
  initialValue?: IncidentInput;
  isEditing: boolean;
  pending: boolean;
  onCancel: () => void;
  onSave: (value: IncidentInput) => Promise<void>;
}

const emptyIncident: IncidentInput = {
  intersectionName: "",
  description: "",
  severity: "Medium"
};

export function IncidentForm({ initialValue, isEditing, pending, onCancel, onSave }: IncidentFormProps) {
  const [value, setValue] = useState<IncidentInput>(initialValue ?? emptyIncident);
  const [validationMessage, setValidationMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedValue = {
      ...value,
      intersectionName: value.intersectionName.trim(),
      description: value.description.trim()
    };
    if (!trimmedValue.intersectionName || !trimmedValue.description) {
      setValidationMessage("Enter an intersection name and incident description.");
      return;
    }
    if (trimmedValue.intersectionName.length > 120 || trimmedValue.description.length > 1000) {
      setValidationMessage("The intersection name must be 120 characters or less and the description 1,000 or less.");
      return;
    }

    setValidationMessage("");
    await onSave(trimmedValue);
  }

  function updateField<Key extends keyof IncidentInput>(key: Key, nextValue: IncidentInput[Key]) {
    setValue((current) => ({ ...current, [key]: nextValue }));
  }

  return (
    <form className="incident-form" onSubmit={handleSubmit} noValidate>
      <div className="form-heading">
        <div>
          <span className="eyebrow">{isEditing ? "UPDATE RECORD" : "NEW REPORT"}</span>
          <h2>{isEditing ? "Edit incident" : "Report an incident"}</h2>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form">
          ×
        </button>
      </div>
      <div className="form-fields">
        <label>
          Intersection
          <input
            autoFocus
            disabled={pending}
            maxLength={120}
            value={value.intersectionName}
            onChange={(event) => updateField("intersectionName", event.target.value)}
            placeholder="e.g. Main St & 1st Ave"
          />
        </label>
        <label>
          Severity
          <select
            value={value.severity}
            disabled={pending}
            onChange={(event) => updateField("severity", event.target.value as Severity)}
          >
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
          </select>
        </label>
        <label className="description-field">
          Description
          <textarea
            disabled={pending}
            maxLength={1000}
            rows={3}
            value={value.description}
            onChange={(event) => updateField("description", event.target.value)}
            placeholder="Describe what is happening and any impact on traffic..."
          />
        </label>
      </div>
      {validationMessage && <p className="field-error" role="alert">{validationMessage}</p>}
      <div className="form-actions">
        <button className="button button-secondary" type="button" onClick={onCancel} disabled={pending}>
          Cancel
        </button>
        <button className="button button-primary" type="submit" disabled={pending}>
          {pending ? "Saving..." : isEditing ? "Save changes" : "Create incident"}
        </button>
      </div>
    </form>
  );
}

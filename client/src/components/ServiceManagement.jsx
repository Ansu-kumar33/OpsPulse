import { useCallback, useEffect, useRef, useState } from "react";
import apiClient from "../api/client.js";

const emptyService = {
  name: "",
  description: "",
  status: "operational",
};

function getErrorMessage(error) {
  return (
    error.response?.data?.error ??
    "Something went wrong. Check that the API is available and try again."
  );
}

function ServiceForm({ service, saving, onCancel, onSubmit }) {
  const [values, setValues] = useState(service ?? emptyService);

  function updateField(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function submit(event) {
    event.preventDefault();
    onSubmit(values);
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onCancel();
    }}>
      <section
        className="form-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="service-form-title"
      >
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">SERVICE DETAILS</p>
            <h2 id="service-form-title">{service ? "Edit service" : "Add a service"}</h2>
          </div>
          <button className="icon-button" onClick={onCancel} aria-label="Close form">
            ×
          </button>
        </div>
        <form className="management-form" onSubmit={submit}>
          <label>
            Service name
            <input
              autoFocus
              maxLength={120}
              name="name"
              onChange={updateField}
              placeholder="e.g. API Gateway"
              required
              value={values.name}
            />
          </label>
          <label>
            Description <span className="optional-label">Optional</span>
            <textarea
              maxLength={1000}
              name="description"
              onChange={updateField}
              placeholder="What does this service do?"
              rows={3}
              value={values.description}
            />
          </label>
          <label>
            Current status
            <select name="status" onChange={updateField} value={values.status}>
              <option value="operational">Operational</option>
              <option value="degraded">Degraded</option>
              <option value="down">Down</option>
            </select>
          </label>
          <div className="dialog-actions">
            <button className="button button-secondary" onClick={onCancel} type="button">
              Cancel
            </button>
            <button className="button button-primary" disabled={saving} type="submit">
              {saving ? "Saving…" : service ? "Save changes" : "Create service"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function ServiceManagement({ onDataChange }) {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [formService, setFormService] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const loadServices = useCallback(async (signal) => {
    setLoading(true);
    setListError("");
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (status) params.status = status;
      const { data } = await apiClient.get("/services", { params, signal });
      setServices(data);
    } catch (requestError) {
      if (requestError.code !== "ERR_CANCELED") {
        setServices([]);
        setListError(getErrorMessage(requestError));
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => loadServices(controller.signal), 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadServices]);

  async function saveService(values) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      if (formService) {
        await apiClient.patch(`/services/${formService._id}`, values);
        setNotice("Service changes saved.");
      } else {
        await apiClient.post("/services", values);
        setNotice("Service created.");
      }
      setFormOpen(false);
      setFormService(null);
      await loadServices();
      onDataChange();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function deleteService(service) {
    if (!window.confirm(`Delete service "${service.name}"? This cannot be undone.`)) return;
    setError("");
    setNotice("");
    try {
      await apiClient.delete(`/services/${service._id}`);
      setNotice("Service deleted.");
      await loadServices();
      onDataChange();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }

  function openForm(service = null) {
    setFormService(service);
    setFormOpen(true);
    setError("");
  }

  return (
    <section className="management-page">
      {formOpen && (
        <ServiceForm
          key={formService?._id ?? "new-service"}
          onCancel={() => setFormOpen(false)}
          onSubmit={saveService}
          saving={saving}
          service={formService}
        />
      )}
      {notice && (
        <div className="notice-banner" role="status">
          <span>✓</span> {notice}
          <button onClick={() => setNotice("")} aria-label="Dismiss message">
            ×
          </button>
        </div>
      )}
      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button onClick={() => setError("")} aria-label="Dismiss error">
            ×
          </button>
        </div>
      )}
      <div className="management-toolbar">
        <label className="search-field">
          <span aria-hidden="true">⌕</span>
          <input
            aria-label="Search services"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search services…"
            value={search}
          />
        </label>
        <select
          aria-label="Filter services by status"
          className="filter-select"
          onChange={(event) => setStatus(event.target.value)}
          value={status}
        >
          <option value="">All statuses</option>
          <option value="operational">Operational</option>
          <option value="degraded">Degraded</option>
          <option value="down">Down</option>
        </select>
        {(search || status) && (
          <button
            className="button button-secondary"
            type="button"
            onClick={() => {
              setSearch("");
              setStatus("");
            }}
          >
            Clear filters
          </button>
        )}
        <button className="button button-primary create-button" onClick={() => openForm()}>
          <span aria-hidden="true">+</span> Add service
        </button>
      </div>
      <div className="management-panel">
        <div className="management-list-heading service-list-heading">
          <span>Service</span>
          <span>Status</span>
          <span>Last updated</span>
          <span className="actions-heading">Actions</span>
        </div>
        {loading ? (
          <div className="list-feedback" role="status">
            <span className="loading-spinner" /> Loading services…
          </div>
        ) : listError ? (
          <div className="empty-state list-empty list-error" role="alert">
            <div className="empty-icon">!</div>
            <h3>Could not load services</h3>
            <p>{listError}</p>
            <button
              className="button button-primary mt-5"
              onClick={() => loadServices()}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : services.length === 0 ? (
          <div className="empty-state list-empty">
            <div className="empty-icon">▣</div>
            <h3>{search || status ? "No matching services" : "No services yet"}</h3>
            <p>
              {search || status
                ? "Try changing the search or status filter."
                : "Add your first service to start tracking its operational status."}
            </p>
            {!search && !status && (
              <button className="button button-primary mt-5" onClick={() => openForm()}>
                Add your first service
              </button>
            )}
          </div>
        ) : (
          services.map((service) => (
            <article className="management-list-row service-list-row" key={service._id}>
              <div className="record-primary">
                <span className={`service-avatar service-avatar-${service.status}`}>
                  {service.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="record-copy">
                  <strong>{service.name}</strong>
                  <small>{service.description || "No description provided"}</small>
                  <small>
                    {service.linkedIncidentCount ?? 0} linked{" "}
                    {(service.linkedIncidentCount ?? 0) === 1 ? "incident" : "incidents"}
                  </small>
                </span>
              </div>
              <span className={`status-pill status-${service.status}`}>
                <i /> {service.status.replace("_", " ")}
              </span>
              <span className="record-date">
                {service.updatedAt
                  ? new Date(service.updatedAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  : "—"}
              </span>
              <div className="record-actions">
                <button onClick={() => openForm(service)} aria-label={`Edit ${service.name}`}>
                  Edit
                </button>
                <button
                  className="delete-action"
                  onClick={() => deleteService(service)}
                  aria-label={`Delete ${service.name}`}
                >
                  Delete
                </button>
              </div>
            </article>
          ))
        )}
      </div>
      {!loading && !listError && (
        <p className="record-count">
          {services.length} {services.length === 1 ? "service" : "services"}
          {search || status ? " matching filters" : " in your workspace"}
        </p>
      )}
    </section>
  );
}

export default ServiceManagement;

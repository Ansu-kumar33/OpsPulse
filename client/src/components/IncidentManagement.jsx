import { useCallback, useEffect, useRef, useState } from "react";
import apiClient from "../api/client.js";

const emptyIncident = {
  title: "",
  description: "",
  severity: "medium",
  status: "open",
  service: "",
  assignedTo: "",
};

function getErrorMessage(error) {
  return (
    error.response?.data?.error ??
    "Something went wrong. Check that the API is available and try again."
  );
}

function IncidentForm({
  incident,
  services,
  teamMembers,
  timeline,
  timelineLoading,
  timelineError,
  onTimelineRetry,
  saving,
  onCancel,
  onSubmit,
}) {
  const [values, setValues] = useState(
    incident
      ? {
          title: incident.title,
          description: incident.description,
          severity: incident.severity,
          status: incident.status,
          service: incident.service?._id ?? "",
          assignedTo: incident.assignedTo?._id ?? "",
        }
      : { ...emptyIncident, service: services[0]?._id ?? "", assignedTo: "" },
  );

  function updateField(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function submit(event) {
    event.preventDefault();
    onSubmit(values);
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section
        className="form-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="incident-form-title"
      >
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">INCIDENT DETAILS</p>
            <h2 id="incident-form-title">
              {incident ? "Edit incident" : "Report an incident"}
            </h2>
          </div>
          <button className="icon-button" onClick={onCancel} aria-label="Close form">
            ×
          </button>
        </div>
        {services.length === 0 ? (
          <div className="empty-form-message">
            <p>You need at least one service before you can report an incident.</p>
            <button className="button button-secondary" onClick={onCancel}>
              Close
            </button>
          </div>
        ) : (
          <form className="management-form" onSubmit={submit}>
            <label>
              Incident title
              <input
                autoFocus
                maxLength={160}
                name="title"
                onChange={updateField}
                placeholder="Briefly describe the issue"
                required
                value={values.title}
              />
            </label>
            <label>
              Description
              <textarea
                maxLength={5000}
                name="description"
                onChange={updateField}
                placeholder="What is happening?"
                required
                rows={3}
                value={values.description}
              />
            </label>
            <div className="form-two-columns">
              <label>
                Severity
                <select name="severity" onChange={updateField} value={values.severity}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </label>
              <label>
                Status
                <select
                  className="incident-status-select"
                  name="status"
                  onChange={updateField}
                  value={values.status}
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In progress</option>
                  <option value="resolved">Resolved</option>
                </select>
              </label>
            </div>
            <label>
              Affected service
              <select
                name="service"
                onChange={updateField}
                required
                value={values.service}
              >
                {services.map((service) => (
                  <option key={service._id} value={service._id}>
                    {service.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Assigned to
              <select name="assignedTo" onChange={updateField} value={values.assignedTo}>
                <option value="">Unassigned</option>
                {teamMembers.map((member) => (
                  <option key={member._id} value={member._id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
            {incident && (
              <section className="incident-timeline" aria-label="Incident activity timeline">
                <div className="timeline-heading">
                  <strong>Activity timeline</strong>
                  <span>{timeline.length} events</span>
                </div>
                {timelineLoading ? (
                  <p className="timeline-feedback">Loading timeline…</p>
                ) : timelineError ? (
                  <div className="inline-error" role="alert">
                    <span>{timelineError}</span>
                    <button type="button" onClick={onTimelineRetry}>Retry</button>
                  </div>
                ) : timeline.length === 0 ? (
                  <p className="timeline-feedback">No activity history is available.</p>
                ) : (
                  <ol>
                    {timeline.map((event) => (
                      <li key={event._id}>
                        <span className="timeline-dot" />
                        <div>
                          <strong>{event.description}</strong>
                          <time dateTime={event.createdAt}>
                            {new Date(event.createdAt).toLocaleString()}
                          </time>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            )}
            <div className="dialog-actions">
              <button className="button button-secondary" onClick={onCancel} type="button">
                Cancel
              </button>
              <button className="button button-primary" disabled={saving} type="submit">
                {saving ? "Saving…" : incident ? "Save changes" : "Create incident"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

function IncidentManagement({ onDataChange }) {
  const [incidents, setIncidents] = useState([]);
  const [services, setServices] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [formIncident, setFormIncident] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [timeline, setTimeline] = useState([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState("");
  const timelineRequestRef = useRef(null);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });
  const [teamManagementOpen, setTeamManagementOpen] = useState(false);
  const [teamMemberName, setTeamMemberName] = useState("");
  const [memberSaving, setMemberSaving] = useState(false);
  const memberSavingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const loadIncidents = useCallback(async (signal) => {
    setLoading(true);
    setListError("");
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (severity) params.severity = severity;
      if (status) params.status = status;
      if (assignedTo) params.assignedTo = assignedTo;
      params.page = pagination.page;
      params.limit = pagination.limit;
      const [incidentResponse, serviceResponse, memberResponse] = await Promise.all([
        apiClient.get("/incidents", { params, signal }),
        apiClient.get("/services", { signal }),
        apiClient.get("/team-members", { signal }),
      ]);
      if (Array.isArray(incidentResponse.data)) {
        setIncidents(incidentResponse.data);
      } else {
        setIncidents(incidentResponse.data.incidents ?? []);
        setPagination(incidentResponse.data.pagination ?? pagination);
      }
      setServices(serviceResponse.data);
      setTeamMembers(memberResponse.data);
    } catch (requestError) {
      if (requestError.code !== "ERR_CANCELED") {
        setIncidents([]);
        setServices([]);
        setTeamMembers([]);
        setListError(getErrorMessage(requestError));
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [assignedTo, pagination.limit, pagination.page, search, severity, status]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => loadIncidents(controller.signal), 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadIncidents]);

  async function saveIncident(values) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      if (formIncident) {
        await apiClient.patch(`/incidents/${formIncident._id}`, {
          ...values,
          assignedTo: values.assignedTo || null,
        });
        setNotice("Incident changes saved.");
      } else {
        await apiClient.post("/incidents", {
          ...values,
          assignedTo: values.assignedTo || null,
        });
        setNotice("Incident created.");
      }
      setFormOpen(false);
      setFormIncident(null);
      await loadIncidents();
      onDataChange();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function deleteIncident(incident) {
    if (!window.confirm(`Delete incident "${incident.title}"? This cannot be undone.`)) return;
    setError("");
    setNotice("");
    try {
      await apiClient.delete(`/incidents/${incident._id}`);
      setNotice("Incident deleted.");
      await loadIncidents();
      onDataChange();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }

  function openForm(incident = null) {
    timelineRequestRef.current?.abort();
    setFormIncident(incident);
    setFormOpen(true);
    setTimeline([]);
    setTimelineError("");
    setError("");
    if (incident) {
      setTimelineLoading(true);
      const controller = new AbortController();
      timelineRequestRef.current = controller;
      apiClient
        .get(`/incidents/${incident._id}`, { signal: controller.signal })
        .then(({ data }) => {
          if (timelineRequestRef.current === controller) {
            setTimeline(data.timeline ?? []);
            setTimelineError("");
          }
        })
        .catch((requestError) => {
          if (
            timelineRequestRef.current === controller &&
            requestError.code !== "ERR_CANCELED"
          ) {
            setTimelineError(getErrorMessage(requestError));
          }
        })
        .finally(() => {
          if (timelineRequestRef.current === controller) {
            setTimelineLoading(false);
          }
        });
    }
  }

  async function createTeamMember(event) {
    event.preventDefault();
    const name = teamMemberName.trim();
    if (!name || memberSavingRef.current) return;
    memberSavingRef.current = true;
    setMemberSaving(true);
    setError("");
    try {
      await apiClient.post("/team-members", { name });
      setTeamMemberName("");
      setNotice("Team member added. Assignments are not authenticated user accounts.");
      await loadIncidents();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      memberSavingRef.current = false;
      setMemberSaving(false);
    }
  }

  async function deleteTeamMember(member) {
    if (!window.confirm(`Remove ${member.name} from this team roster?`)) return;
    setError("");
    try {
      await apiClient.delete(`/team-members/${member._id}`);
      setNotice(`${member.name} removed from the roster.`);
      await loadIncidents();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }

  return (
    <section className="management-page">
      {formOpen && (
        <IncidentForm
          key={formIncident?._id ?? "new-incident"}
          incident={formIncident}
          teamMembers={teamMembers}
          timeline={timeline}
          timelineLoading={timelineLoading}
          timelineError={timelineError}
          onTimelineRetry={() => openForm(formIncident)}
          onCancel={() => {
            timelineRequestRef.current?.abort();
            setTimelineLoading(false);
            setFormOpen(false);
          }}
          onSubmit={saveIncident}
          saving={saving}
          services={services}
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
            aria-label="Search incidents"
            onChange={(event) => {
              setSearch(event.target.value);
              setPagination((current) => ({ ...current, page: 1 }));
            }}
            placeholder="Search incidents…"
            value={search}
          />
        </label>
        <select
          aria-label="Filter incidents by severity"
          className="filter-select"
          onChange={(event) => {
            setSeverity(event.target.value);
            setPagination((current) => ({ ...current, page: 1 }));
          }}
          value={severity}
        >
          <option value="">All severities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
        <select
          aria-label="Filter incidents by status"
          className="filter-select"
          onChange={(event) => {
            setStatus(event.target.value);
            setPagination((current) => ({ ...current, page: 1 }));
          }}
          value={status}
        >
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In progress</option>
          <option value="resolved">Resolved</option>
        </select>
        <select
          aria-label="Filter incidents by assignee"
          className="filter-select"
          onChange={(event) => {
            setAssignedTo(event.target.value);
            setPagination((current) => ({ ...current, page: 1 }));
          }}
          value={assignedTo}
        >
          <option value="">All assignees</option>
          <option value="unassigned">Unassigned</option>
          {teamMembers.map((member) => (
            <option key={member._id} value={member._id}>
              {member.name}
            </option>
          ))}
        </select>
        {(search || severity || status || assignedTo) && (
          <button
            className="button button-secondary"
            type="button"
            onClick={() => {
              setSearch("");
              setSeverity("");
              setStatus("");
              setAssignedTo("");
              setPagination((current) => ({ ...current, page: 1 }));
            }}
          >
            Clear filters
          </button>
        )}
          <button
            className="button button-secondary"
            onClick={() => setTeamManagementOpen((current) => !current)}
            type="button"
          >
            {teamManagementOpen ? "Close team" : "Manage team"}
          </button>
        <button
          className="button button-primary create-button"
          disabled={services.length === 0}
          onClick={() => openForm()}
          title={services.length === 0 ? "Create a service before reporting an incident" : ""}
        >
          <span aria-hidden="true">+</span> Report incident
        </button>
      </div>
      {teamManagementOpen && (
        <section className="team-management-panel">
          <div>
            <h2>Team roster</h2>
            <p>These names are assignment labels, not authenticated accounts.</p>
          </div>
          <form onSubmit={createTeamMember}>
            <input
              aria-label="New team member name"
              maxLength={80}
              onChange={(event) => setTeamMemberName(event.target.value)}
              placeholder="Team member name"
              required
              value={teamMemberName}
            />
            <button className="button button-primary" disabled={memberSaving}>
              {memberSaving ? "Adding…" : "Add member"}
            </button>
          </form>
          {teamMembers.length === 0 ? (
            <p className="team-empty">No team members yet. Incidents can remain unassigned.</p>
          ) : (
            <ul>
              {teamMembers.map((member) => (
                <li key={member._id}>
                  <span>{member.name}</span>
                  <button
                    className="delete-action"
                    onClick={() => deleteTeamMember(member)}
                    type="button"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <div className="management-panel">
        <div className="management-list-heading incident-list-heading">
          <span>Incident</span>
          <span>Service</span>
          <span>Severity</span>
          <span>Status</span>
          <span>Assignee</span>
          <span className="actions-heading">Actions</span>
        </div>
        {loading ? (
          <div className="list-feedback" role="status">
            <span className="loading-spinner" /> Loading incidents…
          </div>
        ) : listError ? (
          <div className="empty-state list-empty list-error" role="alert">
            <div className="empty-icon">!</div>
            <h3>Could not load incidents</h3>
            <p>{listError}</p>
            <button
              className="button button-primary mt-5"
              onClick={() => loadIncidents()}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : incidents.length === 0 ? (
          <div className="empty-state list-empty">
            <div className="empty-icon empty-icon-green">✓</div>
            <h3>{search || severity || status || assignedTo ? "No matching incidents" : "No incidents recorded"}</h3>
            <p>
              {search || severity || status || assignedTo
                ? "Try changing the search or filters."
                : "When an issue occurs, report it here to keep your team informed."}
            </p>
            {!search && !severity && !status && services.length > 0 && (
              <button className="button button-primary mt-5" onClick={() => openForm()}>
                Report an incident
              </button>
            )}
          </div>
        ) : (
          incidents.map((incident) => (
            <article className="management-list-row incident-list-row" key={incident._id}>
              <div className="incident-record">
                <span className={`incident-marker marker-${incident.severity}`}>
                  {incident.severity === "critical" ? "!" : "•"}
                </span>
                <span className="record-copy">
                  <strong>{incident.title}</strong>
                  <small>{incident.description}</small>
                  <small>
                    Created {incident.createdAt ? new Date(incident.createdAt).toLocaleString() : "—"}
                    {" · "}Updated {incident.updatedAt ? new Date(incident.updatedAt).toLocaleString() : "—"}
                  </small>
                </span>
              </div>
              <span className="incident-service">{incident.service?.name ?? "Unknown service"}</span>
              <span className={severityClass(incident.severity)}>{incident.severity}</span>
              <span className={`status-pill status-${incident.status}`}>
                <i /> {incident.status.replace("_", " ")}
              </span>
              <span className="incident-assignee">
                {incident.assignedTo?.name ?? "Unassigned"}
              </span>
              <div className="record-actions">
                <button onClick={() => openForm(incident)} aria-label={`Edit ${incident.title}`}>
                  Edit
                </button>
                <button
                  className="delete-action"
                  onClick={() => deleteIncident(incident)}
                  aria-label={`Delete ${incident.title}`}
                >
                  Delete
                </button>
              </div>
            </article>
          ))
        )}
      </div>
      {!loading && !listError && (
        <>
          <div className="activity-pagination incident-pagination">
            <span>
              {pagination.total} {pagination.total === 1 ? "incident" : "incidents"}
            </span>
            <div>
              <button
                className="button button-secondary"
                disabled={pagination.page <= 1 || loading}
                onClick={() =>
                  setPagination((current) => ({ ...current, page: current.page - 1 }))
                }
              >
                Previous
              </button>
              <span>
                Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
              </span>
              <button
                className="button button-secondary"
                disabled={pagination.page >= pagination.totalPages || loading}
                onClick={() =>
                  setPagination((current) => ({ ...current, page: current.page + 1 }))
                }
              >
                Next
              </button>
            </div>
          </div>
          <p className="record-count">
            Showing {incidents.length}{" "}
            {search || severity || status || assignedTo ? "matching" : "workspace"}{" "}
            {incidents.length === 1 ? "incident" : "incidents"}
          </p>
        </>
      )}
    </section>
  );
}

function severityClass(severity) {
  return `severity-tag severity-${severity ?? "medium"}`;
}

export default IncidentManagement;

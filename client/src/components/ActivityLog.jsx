import { useCallback, useEffect, useState } from "react";
import apiClient from "../api/client.js";

const actionOptions = [
  ["service.created", "Service created"],
  ["service.updated", "Service updated"],
  ["service.deleted", "Service deleted"],
  ["incident.created", "Incident created"],
  ["incident.updated", "Incident updated"],
  ["incident.deleted", "Incident deleted"],
  ["incident.assigned", "Incident assigned"],
  ["incident.status_changed", "Incident status changed"],
  ["incident.severity_changed", "Incident severity changed"],
  ["incident.resolved", "Incident resolved"],
];

function getErrorMessage(error) {
  return (
    error.response?.data?.error ??
    "Could not load activity. Check that the API is available and try again."
  );
}

function ActivityLog() {
  const [activities, setActivities] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [search, setSearch] = useState("");
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [retryNonce, setRetryNonce] = useState(0);

  const loadActivities = useCallback(async (signal) => {
    setLoading(true);
    setListError("");
    try {
      const params = { page: pagination.page, limit: pagination.limit };
      if (search.trim()) params.search = search.trim();
      if (entityType) params.entityType = entityType;
      if (action) params.action = action;
      const { data } = await apiClient.get("/activities", {
        params,
        signal,
      });
      setActivities(data.activities);
      setPagination(data.pagination);
    } catch (requestError) {
      if (requestError.code !== "ERR_CANCELED") {
        setActivities([]);
        setListError(getErrorMessage(requestError));
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [action, entityType, pagination.limit, pagination.page, search]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => loadActivities(controller.signal), 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadActivities, retryNonce]);

  function updateFilter(setter) {
    return (event) => {
      setter(event.target.value);
      setPagination((current) => ({ ...current, page: 1 }));
    };
  }

  return (
    <section className="management-page">
      <div className="management-toolbar">
        <label className="search-field">
          <span aria-hidden="true">⌕</span>
          <input
            aria-label="Search activity"
            onChange={updateFilter(setSearch)}
            placeholder="Search activity…"
            value={search}
          />
        </label>
        <select
          aria-label="Filter activity by entity type"
          className="filter-select"
          onChange={updateFilter(setEntityType)}
          value={entityType}
        >
          <option value="">All entity types</option>
          <option value="service">Services</option>
          <option value="incident">Incidents</option>
        </select>
        <select
          aria-label="Filter activity by action"
          className="filter-select"
          onChange={updateFilter(setAction)}
          value={action}
        >
          <option value="">All actions</option>
          {actionOptions.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {(search || entityType || action) && (
          <button
            className="button button-secondary"
            onClick={() => {
              setSearch("");
              setEntityType("");
              setAction("");
              setPagination((current) => ({ ...current, page: 1 }));
            }}
            type="button"
          >
            Clear filters
          </button>
        )}
      </div>
      <div className="management-panel activity-panel">
        {loading ? (
          <div className="list-feedback" role="status">
            <span className="loading-spinner" /> Loading activity…
          </div>
        ) : listError ? (
          <div className="empty-state list-empty list-error" role="alert">
            <div className="empty-icon">!</div>
            <h3>Could not load activity</h3>
            <p>{listError}</p>
            <button
              className="button button-primary mt-5"
              onClick={() => setRetryNonce((current) => current + 1)}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : activities.length === 0 ? (
          <div className="empty-state list-empty">
            <div className="empty-icon">◷</div>
            <h3>{search || entityType || action ? "No matching activity" : "No activity recorded"}</h3>
            <p>
              {search || entityType || action
                ? "Try changing the search or filters."
                : "Service and incident changes will appear here."}
            </p>
          </div>
        ) : (
          <>
            <div className="activity-list-heading">
              <span aria-hidden="true" />
              <span>Activity</span>
              <span>Entity</span>
              <span>Recorded</span>
            </div>
            {activities.map((activity) => (
              <article className="activity-row" key={activity._id}>
                <span className="activity-symbol" aria-hidden="true">
                  {activity.entityType === "incident" ? "◉" : "▣"}
                </span>
                <div className="activity-description">
                  <strong>{activity.description}</strong>
                  {activity.changes?.length > 0 && (
                    <small>
                      {activity.changes
                        .map(({ previousValue, newValue }) =>
                          previousValue
                            ? `${previousValue} → ${newValue || "Unassigned"}`
                            : newValue,
                        )
                        .join(" · ")}
                    </small>
                  )}
                  <small className="activity-id">{activity.entityId}</small>
                </div>
                <span className={`activity-entity activity-entity-${activity.entityType}`}>
                  {activity.entityType}: {activity.entityName}
                </span>
                <time dateTime={activity.createdAt}>
                  {new Date(activity.createdAt).toLocaleString()}
                </time>
              </article>
            ))}
          </>
        )}
      </div>
      {!loading && !listError && (
        <div className="activity-pagination">
          <span>
            {pagination.total} {pagination.total === 1 ? "event" : "events"}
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
      )}
      <p className="activity-disclaimer">
        Events are generated by the API. Actor identity is not authenticated in this application.
      </p>
    </section>
  );
}

export default ActivityLog;

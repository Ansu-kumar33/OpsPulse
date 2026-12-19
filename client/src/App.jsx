import { useCallback, useEffect, useState } from "react";
import apiClient from "./api/client.js";
import ActivityLog from "./components/ActivityLog.jsx";
import IncidentManagement from "./components/IncidentManagement.jsx";
import ServiceManagement from "./components/ServiceManagement.jsx";

const navigation = [
  { label: "Overview", icon: "◫", section: "overview" },
  { label: "Services", icon: "▣", section: "services" },
  { label: "Incidents", icon: "◉", section: "incidents" },
  { label: "Activity", icon: "◷", section: "activity" },
];

function MetricCard({ label, value, detail, icon, tone }) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`} aria-hidden="true">
        {icon}
      </div>
      <p className="metric-label">{label}</p>
      <p className="metric-value">{value}</p>
      <p className="metric-detail">{detail}</p>
    </article>
  );
}

function formatRelativeTime(dateValue) {
  if (!dateValue) return "Recently";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "Recently";

  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hr ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function severityClass(severity) {
  return `severity-tag severity-${severity ?? "medium"}`;
}

function HorizontalChart({ title, eyebrow, values, colors }) {
  const entries = Object.entries(values);
  const maximum = Math.max(1, ...entries.map(([, count]) => count));
  const total = entries.reduce((sum, [, count]) => sum + count, 0);

  return (
    <article className="panel analytics-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
        </div>
      </div>
      {total === 0 ? (
        <div className="chart-empty">No records to chart yet.</div>
      ) : (
        <div className="bar-chart">
          {entries.map(([label, count]) => (
            <div className="chart-bar-row" key={label}>
              <span>{label.replace("_", " ")}</span>
              <div
                className="chart-bar-track"
                role="progressbar"
                aria-label={`${label.replace("_", " ")} count`}
                aria-valuemin={0}
                aria-valuemax={maximum}
                aria-valuenow={count}
              >
                <i
                  className={colors[label]}
                  style={{ width: `${count ? Math.max((count / maximum) * 100, 2) : 0}%` }}
                />
              </div>
              <strong>{count}</strong>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

function IncidentTrendChart({ trends }) {
  const maxCount = Math.max(1, ...trends.map(({ count }) => count));
  const hasIncidents = trends.some(({ count }) => count > 0);
  const points = trends
    .map(({ count }, index) => {
      const x = 20 + (index / Math.max(trends.length - 1, 1)) * 560;
      const y = 150 - (count / maxCount) * 120;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <article className="panel trend-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">CREATED AT · UTC</p>
          <h2>Incident trends</h2>
        </div>
        <span className="incident-count">Last 30 days</span>
      </div>
      <p className="panel-description">Daily incidents grouped by their MongoDB creation timestamp.</p>
      {!hasIncidents ? (
        <div className="chart-empty">No incidents were created during this period.</div>
      ) : (
        <div className="trend-chart">
          <svg viewBox="0 0 600 180" role="img" aria-label="Daily incident trend over the last 30 days">
            {[30, 70, 110, 150].map((y) => (
              <line key={y} x1="20" x2="580" y1={y} y2={y} className="trend-gridline" />
            ))}
            <polyline points={points} className="trend-line" />
          </svg>
          <div className="trend-axis">
            <span>{trends[0]?.date}</span>
            <span>{trends[Math.floor(trends.length / 2)]?.date}</span>
            <span>{trends.at(-1)?.date}</span>
          </div>
        </div>
      )}
    </article>
  );
}

function Dashboard({ data, loading, error, onRetry, updatedAt }) {
  const services = data?.services ?? {};
  const serviceHealth = data?.serviceHealth ?? services;
  const incidentCounts = data?.incidentCounts ?? {};
  const openIncidents = incidentCounts.open ?? data?.openIncidents ?? 0;
  const recentIncidents = data?.recentIncidents ?? [];
  const serviceValues = {
    operational: serviceHealth.operational ?? 0,
    degraded: serviceHealth.degraded ?? 0,
    down: serviceHealth.down ?? 0,
  };
  const severityValues = data?.incidentSeverity ?? {
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };
  const statusValues = data?.incidentStatus ?? { open: 0, in_progress: 0, resolved: 0 };

  if (loading && !data) {
    return (
      <div className="dashboard-loading" role="status" aria-live="polite">
        <span className="loading-spinner" />
        <p>Loading your live service data…</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <section className="feedback-card error-card" role="alert">
        <div className="feedback-icon">!</div>
        <div>
          <h2>Dashboard data is unavailable</h2>
          <p>{error}</p>
          <button className="button button-primary mt-5" onClick={onRetry}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      {error && (
        <div className="inline-error" role="alert">
          Could not refresh the latest data. Showing the last successful update.
          <button onClick={onRetry}>Retry</button>
        </div>
      )}
      <section className="metric-grid analytics-metric-grid" aria-label="Service and incident metrics">
        <MetricCard
          label="Total services"
          value={loading ? "…" : services.total ?? 0}
          detail="Tracked in your workspace"
          icon="▣"
          tone="icon-blue"
        />
        <MetricCard
          label="Operational"
          value={loading ? "…" : serviceValues.operational}
          detail="Running normally"
          icon="✓"
          tone="icon-green"
        />
        <MetricCard
          label="Degraded"
          value={loading ? "…" : serviceValues.degraded}
          detail="Needs attention"
          icon="△"
          tone="icon-amber"
        />
        <MetricCard
          label="Down"
          value={loading ? "…" : serviceValues.down}
          detail="Service unavailable"
          icon="!"
          tone="icon-red"
        />
        <MetricCard
          label="Total incidents"
          value={loading ? "…" : incidentCounts.total ?? 0}
          detail="All recorded incidents"
          icon="◉"
          tone="icon-blue"
        />
        <MetricCard
          label="Open incidents"
          value={loading ? "…" : openIncidents}
          detail="Need attention"
          icon="!"
          tone="icon-red"
        />
        <MetricCard
          label="Critical incidents"
          value={loading ? "…" : incidentCounts.critical ?? 0}
          detail="Across all statuses"
          icon="!"
          tone="icon-amber"
        />
        <MetricCard
          label="Resolved incidents"
          value={loading ? "…" : incidentCounts.resolved ?? 0}
          detail="Successfully resolved"
          icon="✓"
          tone="icon-green"
        />
      </section>

      <section className="analytics-grid">
        <HorizontalChart
          title="Incident severity"
          eyebrow="SEVERITY DISTRIBUTION"
          values={severityValues}
          colors={{
            low: "chart-green",
            medium: "chart-blue",
            high: "chart-amber",
            critical: "chart-red",
          }}
        />
        <HorizontalChart
          title="Incident status"
          eyebrow="STATUS DISTRIBUTION"
          values={statusValues}
          colors={{ open: "chart-red", in_progress: "chart-amber", resolved: "chart-green" }}
        />
        <HorizontalChart
          title="Service health"
          eyebrow="INFRASTRUCTURE"
          values={serviceValues}
          colors={{ operational: "chart-green", degraded: "chart-amber", down: "chart-red" }}
        />
        <IncidentTrendChart trends={data?.incidentTrends ?? []} />
      </section>
      <section className="overview-grid">
        <article className="panel incidents-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">ATTENTION REQUIRED</p>
              <h2>Recent incidents</h2>
            </div>
            <span className="incident-count">{openIncidents} open</span>
          </div>
          <p className="panel-description">
            Latest activity recorded across your services.
          </p>
          {recentIncidents.length === 0 ? (
            <div className="empty-state compact-empty incident-empty">
              <div className="empty-icon empty-icon-green">✓</div>
              <h3>All clear</h3>
              <p>No incidents have been recorded.</p>
            </div>
          ) : (
            <div className="incident-list">
              {recentIncidents.map((incident) => (
                <article className="incident-row" key={incident._id}>
                  <div className={`incident-marker marker-${incident.severity}`}>
                    {incident.severity === "critical" ? "!" : "•"}
                  </div>
                  <div className="incident-copy">
                    <h3>{incident.title}</h3>
                    <p>
                      {incident.service?.name ?? "Unknown service"} ·{" "}
                      {formatRelativeTime(incident.updatedAt ?? incident.createdAt)}
                    </p>
                  </div>
                  <span className={severityClass(incident.severity)}>
                    {incident.severity ?? "medium"}
                  </span>
                </article>
              ))}
            </div>
          )}
        </article>
      </section>
      <footer className="dashboard-footer">
        <span>
          <span className="footer-dot" /> Connected to live workspace data
        </span>
        <span>
          {updatedAt
            ? `Last updated ${updatedAt.toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              })}`
            : "Waiting for first update"}
        </span>
      </footer>
    </>
  );
}

function App() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(0);
  const [activeSection, setActiveSection] = useState("overview");

  const loadDashboard = useCallback(async (signal) => {
    setLoading(true);
    try {
      const { data } = await apiClient.get("/dashboard", { signal });
      setDashboard(data);
      setError("");
      setUpdatedAt(new Date());
    } catch (requestError) {
      if (requestError.code !== "ERR_CANCELED") {
        setError(
          requestError.response?.data?.error ??
            "Check that the API is running and MongoDB is available.",
        );
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    const timer = window.setInterval(() => setLastRefresh(Date.now()), 30000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [lastRefresh, loadDashboard]);

  const refresh = () => setLastRefresh(Date.now());
  const refreshNow = () => {
    if (!loading) setLastRefresh(Date.now());
  };
  const currentPage = navigation.find((item) => item.section === activeSection);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="OpsPulse home">
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <span>Ops<span>Pulse</span></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace-switcher" aria-label="Current workspace" role="status">
          <span className="workspace-avatar">O</span>
          <span className="workspace-name">
            <strong>OpsPulse workspace</strong>
            <small>Local environment</small>
          </span>
        </div>
        <nav className="primary-nav" aria-label="Main navigation">
          <p className="nav-section-label">MONITOR</p>
          {navigation.map((item) => (
            <button
              className={`nav-item ${activeSection === item.section ? "nav-item-active" : ""}`}
              key={item.label}
              aria-current={activeSection === item.section ? "page" : undefined}
              onClick={() => setActiveSection(item.section)}
            >
              <span className="nav-icon" aria-hidden="true">
                {item.icon}
              </span>
              {item.label}
              {item.label === "Incidents" && dashboard?.openIncidents > 0 && (
                <span className="nav-count">{dashboard.openIncidents}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-symbol">?</div>
            <strong>Need a hand?</strong>
            <span>Learn how OpsPulse works</span>
            <span className="support-text">Support: Local administrator</span>
          </div>
          <div className="profile-card">
            <div className="profile-avatar">A</div>
            <div className="profile-name">
              <strong>Local administrator</strong>
              <span>Current workspace</span>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-slash">/</span>
            <strong>{currentPage.label}</strong>
          </div>
          <div className="topbar-actions">
            <span className={`system-status ${error ? "status-error" : ""}`}>
              <i /> {loading && !dashboard ? "Checking systems" : error ? "Connection issue" : "Systems connected"}
            </span>
            <button
              className={`refresh-button ${loading ? "is-refreshing" : ""}`}
              onClick={refreshNow}
              disabled={loading}
              aria-label="Refresh dashboard data"
              title="Refresh dashboard"
            >
              ↻
            </button>
            <span className="top-avatar" aria-label="Local administrator">
              A
            </span>
          </div>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div>
              <p className="eyebrow page-eyebrow">
                {activeSection === "overview" ? "MONITORING CENTER" : "WORKSPACE"}
              </p>
              <h1>
                {activeSection === "overview"
                  ? "Service overview"
                  : activeSection === "services"
                    ? "Services"
                    : activeSection === "incidents"
                      ? "Incidents"
                      : "Activity"}{" "}
                {activeSection === "overview" && <span>✦</span>}
              </h1>
              <p className="page-subtitle">
                {activeSection === "overview"
                  ? "Here’s what’s happening across your services today."
                  : activeSection === "services"
                    ? "Manage the services you monitor in this workspace."
                    : activeSection === "incidents"
                      ? "Track issues and keep incident status up to date."
                      : "Review persistent service and incident events."}
              </p>
            </div>
            {activeSection === "overview" && (
              <button className="button button-secondary" onClick={refresh}>
                <span aria-hidden="true">↻</span> Refresh data
              </button>
            )}
          </section>

          {activeSection === "overview" ? (
            <Dashboard
              data={dashboard}
              loading={loading}
              error={error}
              onRetry={refresh}
              updatedAt={updatedAt}
            />
          ) : activeSection === "services" ? (
            <ServiceManagement onDataChange={refresh} />
          ) : activeSection === "incidents" ? (
            <IncidentManagement onDataChange={refresh} />
          ) : (
            <ActivityLog />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;

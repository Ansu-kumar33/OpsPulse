import { Router } from "express";
import Incident from "../models/Incident.js";
import Service from "../models/Service.js";

const router = Router();
const trendDays = 30;

export function createTrendBuckets(startDate, groupedCounts) {
  const countsByDate = new Map(groupedCounts.map(({ _id, count }) => [_id, count]));
  return Array.from({ length: trendDays }, (_, index) => {
    const date = new Date(startDate);
    date.setUTCDate(date.getUTCDate() + index);
    const key = date.toISOString().slice(0, 10);
    return { date: key, count: countsByDate.get(key) ?? 0 };
  });
}

export function summarizeServices(rows) {
  const totals = rows[0] ?? {};
  return {
    total: totals.total ?? 0,
    operational: totals.operational ?? 0,
    degraded: totals.degraded ?? 0,
    down: totals.down ?? 0,
  };
}

router.get("/", async (_request, response, next) => {
  try {
    const today = new Date();
    const trendEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1));
    const trendStart = new Date(trendEnd);
    trendStart.setUTCDate(trendStart.getUTCDate() - trendDays);

    const [
      serviceTotals,
      totalIncidents,
      openIncidents,
      criticalIncidents,
      resolvedIncidents,
      severityRows,
      statusRows,
      trendRows,
      recentIncidents,
    ] = await Promise.all([
      Service.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            operational: {
              $sum: { $cond: [{ $eq: ["$status", "operational"] }, 1, 0] },
            },
            degraded: { $sum: { $cond: [{ $eq: ["$status", "degraded"] }, 1, 0] } },
            down: {
              $sum: {
                $cond: [
                  {
                    $in: [
                      "$status",
                      ["down", "partial_outage", "major_outage", "maintenance"],
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      Incident.countDocuments({}),
      Incident.countDocuments({ status: { $nin: ["resolved"] } }),
      Incident.countDocuments({ severity: "critical" }),
      Incident.countDocuments({ status: "resolved" }),
      Incident.aggregate([{ $group: { _id: "$severity", count: { $sum: 1 } } }]),
      Incident.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Incident.aggregate([
        { $match: { createdAt: { $gte: trendStart, $lt: trendEnd } } },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
                timezone: "UTC",
              },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Incident.find()
        .populate("service", "name status")
        .populate("assignedTo", "name")
        .sort({ createdAt: -1, _id: -1 })
        .limit(6),
    ]);

    const severityCounts = { low: 0, medium: 0, high: 0, critical: 0 };
    for (const { _id, count } of severityRows) {
      if (Object.hasOwn(severityCounts, _id)) severityCounts[_id] = count;
    }

    const statusCounts = { open: 0, in_progress: 0, resolved: 0 };
    for (const { _id, count } of statusRows) {
      if (_id === "open" || _id === "investigating") statusCounts.open += count;
      if (["in_progress", "identified", "monitoring"].includes(_id)) {
        statusCounts.in_progress += count;
      }
      if (_id === "resolved") statusCounts.resolved += count;
    }

    response.json({
      services: summarizeServices(serviceTotals),
      openIncidents,
      incidentCounts: {
        total: totalIncidents,
        open: openIncidents,
        critical: criticalIncidents,
        resolved: resolvedIncidents,
      },
      incidentSeverity: severityCounts,
      incidentStatus: statusCounts,
      serviceHealth: summarizeServices(serviceTotals),
      incidentTrends: createTrendBuckets(trendStart, trendRows),
      recentIncidents: recentIncidents.map((incident) => {
        const result = incident.toObject();
        if (["investigating", "identified", "monitoring"].includes(result.status)) {
          result.status = result.status === "investigating" ? "open" : "in_progress";
        }
        return result;
      }),
    });
  } catch (error) {
    next(error);
  }
});

export default router;

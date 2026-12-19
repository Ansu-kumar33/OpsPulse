import { Router } from "express";
import { body, param, query, validationResult } from "express-validator";
import mongoose from "mongoose";
import Activity from "../models/Activity.js";
import Incident from "../models/Incident.js";
import Service from "../models/Service.js";
import TeamMember from "../models/TeamMember.js";
import { recordActivity } from "../utils/activity.js";

const router = Router();
const severities = ["low", "medium", "high", "critical"];
const statuses = ["open", "in_progress", "resolved"];
const legacyStatuses = ["investigating", "identified", "monitoring"];
const editableFields = new Set([
  "title",
  "description",
  "severity",
  "status",
  "service",
  "assignedTo",
]);

function validateRequest(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return response.status(400).json({
      error: "Validation failed.",
      details: errors.array().map(({ path, msg }) => ({ field: path, message: msg })),
    });
  }
  return next();
}

function normalizeIncident(incident) {
  const result = incident.toObject ? incident.toObject() : incident;
  if (["investigating", "identified", "monitoring"].includes(result.status)) {
    result.legacyStatus = result.status;
    result.status = result.status === "investigating" ? "open" : "in_progress";
  }
  return result;
}

function escapeSearch(search) {
  return search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function applyFilters(request) {
  const filter = {};
  if (request.query.search) {
    const search = escapeSearch(request.query.search.trim());
    filter.$or = [
      { title: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
    ];
  }
  if (request.query.severity) filter.severity = request.query.severity;

  if (request.query.status === "open") {
    filter.status = { $in: ["open", "investigating"] };
  } else if (request.query.status === "in_progress") {
    filter.status = { $in: ["in_progress", "identified", "monitoring"] };
  } else if (request.query.status) {
    filter.status = request.query.status;
  }
  if (request.query.service) filter.service = request.query.service;
  if (request.query.assignedTo === "unassigned") {
    const unassignedFilter = {
      $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }],
    };
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, unassignedFilter];
      delete filter.$or;
    } else {
      Object.assign(filter, unassignedFilter);
    }
  } else if (request.query.assignedTo) {
    filter.assignedTo = request.query.assignedTo;
  }
  return filter;
}

router.get(
  "/",
  [
    query("search").optional().isString().trim().isLength({ max: 100 }),
    query("severity").optional().isIn(severities),
    query("status").optional().isIn([...statuses, ...legacyStatuses]),
    query("service").optional().isMongoId(),
    query("assignedTo")
      .optional()
      .custom((value) => value === "unassigned" || mongoose.isValidObjectId(value)),
    query("page").optional().isInt({ min: 1 }),
    query("limit").optional().isInt({ min: 1, max: 100 }),
    validateRequest,
  ],
  async (request, response, next) => {
    try {
      const filter = applyFilters(request);
      if (request.query.page || request.query.limit) {
        const page = Number.parseInt(request.query.page ?? "1", 10);
        const limit = Number.parseInt(request.query.limit ?? "20", 10);
        const [incidents, total] = await Promise.all([
          Incident.find(filter)
            .populate("service", "name status")
            .populate("assignedTo", "name")
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit),
          Incident.countDocuments(filter),
        ]);
        return response.json({
          incidents: incidents.map(normalizeIncident),
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        });
      }
      const incidents = await Incident.find(filter)
        .populate("service", "name status")
        .populate("assignedTo", "name")
        .sort({ createdAt: -1, _id: -1 })
        .limit(200);
      return response.json(incidents.map(normalizeIncident));
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  "/:id",
  [param("id").isMongoId(), validateRequest],
  async (request, response, next) => {
    try {
      const incident = await Incident.findById(request.params.id).populate(
        "service",
        "name status",
      ).populate("assignedTo", "name");
      if (!incident) return response.status(404).json({ error: "Incident not found." });
      const timeline = await Activity.find({
        entityType: "incident",
        entityId: incident._id.toString(),
      }).sort({ createdAt: 1, _id: 1 });
      return response.json({ ...normalizeIncident(incident), timeline });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/",
  [
    body("title").isString().trim().isLength({ min: 1, max: 160 }),
    body("description").isString().trim().isLength({ min: 1, max: 5000 }),
    body("severity").optional().isIn(severities),
    body("status").optional().isIn(statuses),
    body("service").isMongoId(),
    body("assignedTo").optional({ nullable: true }).isMongoId(),
    validateRequest,
  ],
  async (request, response, next) => {
    try {
      const linkedService = await Service.exists({ _id: request.body.service });
      if (!linkedService) {
        return response.status(400).json({ error: "Referenced service does not exist." });
      }
      if (request.body.assignedTo && !(await TeamMember.exists({ _id: request.body.assignedTo }))) {
        return response.status(400).json({ error: "Referenced team member does not exist." });
      }
      const incident = await Incident.create({
        title: request.body.title,
        description: request.body.description,
        severity: request.body.severity,
        status: request.body.status,
        service: request.body.service,
        assignedTo: request.body.assignedTo ?? null,
        ...(request.body.status === "resolved" ? { resolvedAt: new Date() } : {}),
      });
      await recordActivity({
        entityType: "incident",
        entityId: incident._id,
        entityName: incident.title,
        action: "incident.created",
        description: "Incident created.",
      });
      if (incident.status === "resolved") {
        await recordActivity({
          entityType: "incident",
          entityId: incident._id,
          entityName: incident.title,
          action: "incident.resolved",
          description: "Incident created as resolved.",
        });
      }
      if (incident.assignedTo) {
        const member = await TeamMember.findById(incident.assignedTo);
        await recordActivity({
          entityType: "incident",
          entityId: incident._id,
          entityName: incident.title,
          action: "incident.assigned",
          description: `Incident assigned to ${member.name}.`,
          changes: [{ field: "assignee", previousValue: "", newValue: member.name }],
        });
      }
      await incident.populate([
        { path: "service", select: "name status" },
        { path: "assignedTo", select: "name" },
      ]);
      return response.status(201).json(normalizeIncident(incident));
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/:id",
  [
    param("id").isMongoId(),
    body().isObject(),
    body().custom((value) => Object.keys(value).every((key) => editableFields.has(key))),
    body("title").optional().isString().trim().isLength({ min: 1, max: 160 }),
    body("description").optional().isString().trim().isLength({ min: 1, max: 5000 }),
    body("severity").optional().isIn(severities),
    body("status").optional().isIn(statuses),
    body("service").optional().isMongoId(),
    body("assignedTo").optional({ nullable: true }).isMongoId(),
    validateRequest,
  ],
  async (request, response, next) => {
    try {
      if (Object.keys(request.body).length === 0) {
        return response.status(400).json({ error: "At least one field is required." });
      }
      if (request.body.service) {
        const linkedService = await Service.exists({ _id: request.body.service });
        if (!linkedService) {
          return response.status(400).json({ error: "Referenced service does not exist." });
        }
      }
      if (
        request.body.assignedTo &&
        !(await TeamMember.exists({ _id: request.body.assignedTo }))
      ) {
        return response.status(400).json({ error: "Referenced team member does not exist." });
      }

      const incident = await Incident.findById(request.params.id);
      if (!incident) return response.status(404).json({ error: "Incident not found." });
      const before = {
        title: incident.title,
        description: incident.description,
        severity: incident.severity,
        status: incident.status,
        service: incident.service.toString(),
        assignedTo: incident.assignedTo?.toString() ?? "",
      };
      for (const field of editableFields) {
        if (Object.hasOwn(request.body, field)) incident[field] = request.body[field];
      }
      if (request.body.status === "resolved" && before.status !== "resolved") {
        incident.resolvedAt = new Date();
      } else if (request.body.status && request.body.status !== "resolved") {
        incident.resolvedAt = null;
      }
      await incident.save();
      const after = {
        title: incident.title,
        description: incident.description,
        severity: incident.severity,
        status: incident.status,
        service: incident.service.toString(),
        assignedTo: incident.assignedTo?.toString() ?? "",
      };
      const activityContext = {
        entityType: "incident",
        entityId: incident._id,
        entityName: incident.title,
      };
      let specificActivityRecorded = false;

      if (before.status !== after.status) {
        specificActivityRecorded = true;
        await recordActivity({
          ...activityContext,
          action: "incident.status_changed",
          description: `Incident status changed from ${before.status} to ${after.status}.`,
          changes: [{
            field: "status",
            previousValue: before.status,
            newValue: after.status,
          }],
        });
        if (after.status === "resolved") {
          await recordActivity({
            ...activityContext,
            action: "incident.resolved",
            description: "Incident resolved.",
          });
        }
      }
      if (before.severity !== after.severity) {
        const change = {
          field: "severity",
          previousValue: before.severity,
          newValue: after.severity,
        };
        specificActivityRecorded = true;
        await recordActivity({
          ...activityContext,
          action: "incident.severity_changed",
          description: `Incident severity changed from ${before.severity} to ${after.severity}.`,
          changes: [change],
        });
      }
      if (before.assignedTo !== after.assignedTo) {
        const [previousMember, nextMember] = await Promise.all([
          before.assignedTo ? TeamMember.findById(before.assignedTo).select("name") : null,
          after.assignedTo ? TeamMember.findById(after.assignedTo).select("name") : null,
        ]);
        const change = {
          field: "assignee",
          previousValue: previousMember?.name ?? "",
          newValue: nextMember?.name ?? "",
        };
        specificActivityRecorded = true;
        await recordActivity({
          ...activityContext,
          action: "incident.assigned",
          description: nextMember
            ? `Incident assigned to ${nextMember.name}.`
            : "Incident assignment cleared.",
          changes: [change],
        });
      }
      const detailFieldsChanged = ["title", "description", "service"].some(
        (field) => before[field] !== after[field],
      );
      if (detailFieldsChanged && !specificActivityRecorded) {
        await recordActivity({
          ...activityContext,
          action: "incident.updated",
          description: "Incident updated.",
        });
      }

      await incident.populate([
        { path: "service", select: "name status" },
        { path: "assignedTo", select: "name" },
      ]);
      return response.json(normalizeIncident(incident));
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:id",
  [param("id").isMongoId(), validateRequest],
  async (request, response, next) => {
    try {
      const incident = await Incident.findById(request.params.id);
      if (!incident) return response.status(404).json({ error: "Incident not found." });
      await incident.deleteOne();
      await recordActivity({
        entityType: "incident",
        entityId: incident._id,
        entityName: incident.title,
        action: "incident.deleted",
        description: "Incident deleted.",
      });
      return response.status(204).end();
    } catch (error) {
      return next(error);
    }
  },
);

export default router;

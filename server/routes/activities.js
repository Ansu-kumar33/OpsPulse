import { Router } from "express";
import { query, validationResult } from "express-validator";
import Activity from "../models/Activity.js";

const router = Router();
const entityTypes = ["service", "incident"];
const actions = [
  "service.created",
  "service.updated",
  "service.deleted",
  "incident.created",
  "incident.updated",
  "incident.deleted",
  "incident.assigned",
  "incident.status_changed",
  "incident.severity_changed",
  "incident.resolved",
];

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

function escapeSearch(search) {
  return search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

router.get(
  "/",
  [
    query("search").optional().isString().trim().isLength({ max: 100 }),
    query("entityType").optional().isIn(entityTypes),
    query("action").optional().isIn(actions),
    query("page").optional().isInt({ min: 1 }),
    query("limit").optional().isInt({ min: 1, max: 100 }),
    validateRequest,
  ],
  async (request, response, next) => {
    try {
      const filter = {};
      if (request.query.entityType) filter.entityType = request.query.entityType;
      if (request.query.action) filter.action = request.query.action;
      if (request.query.search) {
        const search = escapeSearch(request.query.search.trim());
        filter.$or = [
          { entityName: { $regex: search, $options: "i" } },
          { entityId: { $regex: search, $options: "i" } },
          { description: { $regex: search, $options: "i" } },
        ];
      }

      const page = Number.parseInt(request.query.page ?? "1", 10);
      const limit = Number.parseInt(request.query.limit ?? "25", 10);
      const [activities, total] = await Promise.all([
        Activity.find(filter)
          .sort({ createdAt: -1, _id: -1 })
          .skip((page - 1) * limit)
          .limit(limit),
        Activity.countDocuments(filter),
      ]);
      return response.json({
        activities,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      return next(error);
    }
  },
);

export default router;

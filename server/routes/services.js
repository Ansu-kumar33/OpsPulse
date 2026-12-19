import { Router } from "express";
import { body, param, query, validationResult } from "express-validator";
import { recordActivity } from "../utils/activity.js";
import Incident from "../models/Incident.js";
import Service from "../models/Service.js";

const router = Router();
const serviceStatuses = ["operational", "degraded", "down"];
const legacyServiceStatuses = ["partial_outage", "major_outage", "maintenance"];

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

function normalizeService(service) {
  const result = service.toObject ? service.toObject() : service;
  if (["partial_outage", "major_outage", "maintenance"].includes(result.status)) {
    result.legacyStatus = result.status;
    result.status = "down";
  }
  return result;
}

function escapeSearch(search) {
  return search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizedName(name) {
  return name.trim().toLocaleLowerCase("en-US");
}

async function addLinkedIncidentCounts(services) {
  const ids = services.map((service) => service._id);
  const counts = await Incident.aggregate([
    { $match: { service: { $in: ids } } },
    { $group: { _id: "$service", count: { $sum: 1 } } },
  ]);
  const countByService = new Map(counts.map(({ _id, count }) => [_id.toString(), count]));
  return services.map((service) => ({
    ...normalizeService(service),
    linkedIncidentCount: countByService.get(service._id.toString()) ?? 0,
  }));
}

router.get(
  "/",
  [
    query("search").optional().isString().trim().isLength({ max: 100 }),
    query("status").optional().isIn([...serviceStatuses, ...legacyServiceStatuses]),
    validateRequest,
  ],
  async (request, response, next) => {
    try {
      const filter = {};
      if (request.query.search) {
        const search = escapeSearch(request.query.search.trim());
        filter.$or = [
          { name: { $regex: search, $options: "i" } },
          { description: { $regex: search, $options: "i" } },
        ];
      }
      if (request.query.status) {
        const requestedStatus = request.query.status;
        if (requestedStatus === "down") {
          filter.status = { $in: ["down", ...legacyServiceStatuses] };
        } else if (legacyServiceStatuses.includes(requestedStatus)) {
          filter.status = { $in: [requestedStatus, "down"] };
        } else {
          filter.status = requestedStatus;
        }
      }

      const services = await Service.find(filter).sort({ name: 1 });
      response.json(await addLinkedIncidentCounts(services));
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
      const service = await Service.findById(request.params.id);
      if (!service) return response.status(404).json({ error: "Service not found." });
      const linkedIncidentCount = await Incident.countDocuments({ service: service._id });
      return response.json({ ...normalizeService(service), linkedIncidentCount });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/",
  [
    body("name").isString().trim().isLength({ min: 1, max: 120 }),
    body("description").optional().isString().trim().isLength({ max: 1000 }),
    body("status").optional().isIn(serviceStatuses),
    validateRequest,
  ],
  async (request, response, next) => {
    try {
      const existing = await Service.exists({
        normalizedName: normalizedName(request.body.name),
      });
      if (existing) {
        return response.status(409).json({ error: "A service with this name already exists." });
      }
      const service = await Service.create({
        ...request.body,
        normalizedName: normalizedName(request.body.name),
      });
      await recordActivity({
        entityType: "service",
        entityId: service._id,
        entityName: service.name,
        action: "service.created",
        description: "Service created.",
      });
      response.status(201).json(normalizeService(service));
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  "/:id",
  [
    param("id").isMongoId(),
    body().isObject(),
    body("name").optional().isString().trim().isLength({ min: 1, max: 120 }),
    body("description").optional().isString().trim().isLength({ max: 1000 }),
    body("status").optional().isIn(serviceStatuses),
    validateRequest,
  ],
  async (request, response, next) => {
    try {
      if (Object.keys(request.body).length === 0) {
        return response.status(400).json({ error: "At least one field is required." });
      }
      if (request.body.name) {
        const existing = await Service.findOne({
          _id: { $ne: request.params.id },
          normalizedName: normalizedName(request.body.name),
        });
        if (existing) {
          return response.status(409).json({ error: "A service with this name already exists." });
        }
        request.body.normalizedName = normalizedName(request.body.name);
      }
      const service = await Service.findById(request.params.id);
      if (!service) return response.status(404).json({ error: "Service not found." });
      const before = {
        name: service.name,
        description: service.description,
        status: service.status,
      };
      for (const field of ["name", "description", "status"]) {
        if (Object.hasOwn(request.body, field)) service[field] = request.body[field];
      }
      await service.save();
      if (
        before.name !== service.name ||
        before.description !== service.description ||
        before.status !== service.status
      ) {
        await recordActivity({
          entityType: "service",
          entityId: service._id,
          entityName: service.name,
          action: "service.updated",
          description: "Service details updated.",
          changes:
            before.status !== service.status
              ? [{ field: "status", previousValue: before.status, newValue: service.status }]
              : [],
        });
      }
      return response.json(normalizeService(service));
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
      const service = await Service.findById(request.params.id);
      if (!service) return response.status(404).json({ error: "Service not found." });

      if (await Incident.exists({ service: service._id })) {
        return response.status(409).json({
          error: "Service has incidents. Reassign or delete its incidents before deleting it.",
        });
      }

      await service.deleteOne();
      await recordActivity({
        entityType: "service",
        entityId: service._id,
        entityName: service.name,
        action: "service.deleted",
        description: "Service deleted.",
      });
      return response.status(204).end();
    } catch (error) {
      return next(error);
    }
  },
);

export default router;

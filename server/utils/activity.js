import Activity from "../models/Activity.js";

export function recordActivity({
  entityType,
  entityId,
  entityName,
  action,
  description,
  changes = [],
}) {
  return Activity.create({
    entityType,
    entityId: String(entityId),
    entityName,
    action,
    description,
    changes,
  });
}

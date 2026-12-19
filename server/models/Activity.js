import mongoose from "mongoose";

const activitySchema = new mongoose.Schema(
  {
    entityType: {
      type: String,
      enum: ["service", "incident"],
      required: true,
    },
    entityId: {
      type: String,
      required: true,
      maxlength: 64,
    },
    entityName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    action: {
      type: String,
      enum: [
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
      ],
      required: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    changes: [
      {
        field: {
          type: String,
          enum: ["severity", "status", "assignee"],
          required: true,
        },
        previousValue: { type: String, maxlength: 160, default: "" },
        newValue: { type: String, maxlength: 160, default: "" },
      },
    ],
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

activitySchema.index({ entityType: 1, entityId: 1, createdAt: 1 });
activitySchema.index({ createdAt: -1, _id: -1 });
activitySchema.index({ entityType: 1, action: 1, createdAt: -1 });

const Activity = mongoose.models.Activity || mongoose.model("Activity", activitySchema);

export default Activity;

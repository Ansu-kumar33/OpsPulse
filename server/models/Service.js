import mongoose from "mongoose";

const serviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      minlength: 1,
      unique: true,
    },
    normalizedName: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: [
        "operational",
        "degraded",
        "down",
        "partial_outage",
        "major_outage",
        "maintenance",
      ],
      default: "operational",
    },
  },
  { timestamps: true },
);

serviceSchema.pre("validate", function normalizeServiceName() {
  if (typeof this.name === "string") {
    this.normalizedName = this.name.trim().toLocaleLowerCase("en-US");
  }
});

serviceSchema.index({ normalizedName: 1 }, { unique: true });

const Service = mongoose.models.Service || mongoose.model("Service", serviceSchema);

export default Service;

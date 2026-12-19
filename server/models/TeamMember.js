import mongoose from "mongoose";

const teamMemberSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    normalizedName: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
  },
  { timestamps: true },
);

teamMemberSchema.pre("validate", function normalizeMemberName() {
  if (typeof this.name === "string") {
    this.normalizedName = this.name.trim().toLocaleLowerCase("en-US");
  }
});

teamMemberSchema.index({ normalizedName: 1 }, { unique: true });

const TeamMember =
  mongoose.models.TeamMember || mongoose.model("TeamMember", teamMemberSchema);

export default TeamMember;

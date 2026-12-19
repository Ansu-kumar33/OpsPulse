import { Router } from "express";
import { body, param, validationResult } from "express-validator";
import Incident from "../models/Incident.js";
import TeamMember from "../models/TeamMember.js";

const router = Router();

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

router.get("/", async (_request, response, next) => {
  try {
    const members = await TeamMember.find().sort({ name: 1 });
    response.json(members);
  } catch (error) {
    next(error);
  }
});

router.post(
  "/",
  [body("name").isString().trim().isLength({ min: 1, max: 80 }), validateRequest],
  async (request, response, next) => {
    try {
      const normalizedName = request.body.name.trim().toLocaleLowerCase("en-US");
      if (await TeamMember.exists({ normalizedName })) {
        return response.status(409).json({ error: "A team member with this name already exists." });
      }

      const member = await TeamMember.create({ name: request.body.name });
      return response.status(201).json(member);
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
      const member = await TeamMember.findById(request.params.id);
      if (!member) return response.status(404).json({ error: "Team member not found." });
      if (await Incident.exists({ assignedTo: member._id })) {
        return response.status(409).json({
          error: "Team member is assigned to incidents. Reassign them before removing this member.",
        });
      }
      await member.deleteOne();
      return response.status(204).end();
    } catch (error) {
      return next(error);
    }
  },
);

export default router;

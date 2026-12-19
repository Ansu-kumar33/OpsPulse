import cors from "cors";
import express from "express";
import { getDatabaseStatus } from "./config/db.js";
import { errorHandler } from "./middleware/errorHandler.js";
import activityRoutes from "./routes/activities.js";
import dashboardRoutes from "./routes/dashboard.js";
import incidentRoutes from "./routes/incidents.js";
import serviceRoutes from "./routes/services.js";
import teamMemberRoutes from "./routes/teamMembers.js";

export const app = express();

app.use(cors());
app.use(express.json());

app.get("/api/health", (_request, response) => {
  const databaseStatus = getDatabaseStatus();

  response.status(databaseStatus === "connected" ? 200 : 503).json({
    api: "ok",
    database: databaseStatus,
  });
});

app.use("/api/services", serviceRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/team-members", teamMemberRoutes);
app.use("/api/activities", activityRoutes);
app.use(errorHandler);

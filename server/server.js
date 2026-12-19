import mongoose from "mongoose";
import { app } from "./app.js";
import { loadEnv } from "./config/env.js";
import { connectDB } from "./config/db.js";

try {
  const uriVariableName = loadEnv();
  if (uriVariableName === "MONGODB_URI") {
    console.warn("MONGODB_URI is supported as a legacy alias; rename it to MONGO_URI.");
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const port = process.env.PORT ?? 5000;

async function startServer() {
  try {
    await connectDB();
  } catch (error) {
    console.error(`Database connection failed: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const server = app.listen(port, () => {
    console.log(`OpsPulse API listening on port ${port}`);
  });

  mongoose.connection.on("disconnected", () => {
    console.error("MongoDB connection was lost.");
  });

  mongoose.connection.on("error", () => {
    console.error("MongoDB connection error.");
  });

  return server;
}

await startServer();

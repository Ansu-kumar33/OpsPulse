import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const envFilePath = fileURLToPath(new URL("../.env", import.meta.url));

export class EnvConfigurationError extends Error {}

export function getMongoUriVariableName(environment) {
  if (environment.MONGO_URI?.trim()) {
    return "MONGO_URI";
  }

  if (environment.MONGODB_URI?.trim()) {
    return "MONGODB_URI";
  }

  return null;
}

export function loadEnv() {
  const result = dotenv.config({
    path: envFilePath,
    override: true,
  });

  if (result.error) {
    if (result.error.code === "ENOENT") {
      throw new EnvConfigurationError("server/.env was not found.");
    }

    if (result.error.code === "EACCES") {
      throw new EnvConfigurationError("server/.env cannot be read due to file permissions.");
    }

    const errorCode = result.error.code ?? "unknown";
    throw new EnvConfigurationError(
      `Unable to load server/.env (${errorCode}); details suppressed.`,
    );
  }

  const uriVariableName = getMongoUriVariableName(result.parsed ?? {});
  if (!uriVariableName) {
    throw new EnvConfigurationError("MONGO_URI is missing or empty in server/.env.");
  }

  process.env.MONGO_URI = result.parsed[uriVariableName].trim();
  return uriVariableName;
}

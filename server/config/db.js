import mongoose from "mongoose";

export class MongoConnectionError extends Error {}

export function getDatabaseStatus() {
  switch (mongoose.connection.readyState) {
    case 1:
      return "connected";
    case 2:
      return "connecting";
    case 3:
      return "disconnecting";
    default:
      return "disconnected";
  }
}

function collectErrors(error) {
  const pending = [error];
  const visited = new Set();
  const errors = [];

  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || typeof current !== "object" || visited.has(current)) {
      continue;
    }

    visited.add(current);
    errors.push(current);
    pending.push(current.cause, current.reason, current.originalError);

    const servers = current.reason?.servers;
    if (servers instanceof Map) {
      for (const server of servers.values()) {
        pending.push(server.error);
      }
    }
  }

  return errors;
}

export function getSafeMongoErrorMessage(error) {
  const errors = collectErrors(error);
  const codes = errors.map((item) => item.code ?? item.codeName);
  const names = errors.map((item) => item.name ?? "");
  const messages = errors.map((item) => item.message ?? "");

  if (
    codes.some((code) => code === 18 || code === "AuthenticationFailed") ||
    messages.some((message) => /authentication failed|bad auth/i.test(message))
  ) {
    return "MongoDB rejected authentication credentials.";
  }

  if (
    codes.some((code) =>
      ["ENOTFOUND", "EAI_AGAIN", "ESERVFAIL", "ENODATA"].includes(code),
    ) ||
    messages.some((message) =>
      /ENOTFOUND|EAI_AGAIN|ESERVFAIL|ENODATA|querySrv|queryTxt|DNS resolution/i.test(
        message,
      ),
    )
  ) {
    return "MongoDB hostname could not be resolved; check the URI hostname and DNS.";
  }

  if (
    names.some((name) => /MongoParseError|MongoInvalidArgumentError/.test(name)) ||
    messages.some((message) => /invalid connection string|invalid scheme/i.test(message))
  ) {
    return "MongoDB URI is invalid; check its format.";
  }

  if (
    codes.some((code) =>
      ["ETIMEDOUT", "ECONNREFUSED", "ECONNRESET", "ENETUNREACH"].includes(code),
    ) ||
    names.some((name) => /ServerSelection|MongoNetwork|MongoTimeout/.test(name)) ||
    messages.some((message) =>
      /ETIMEDOUT|ECONNREFUSED|ECONNRESET|ENETUNREACH|timed out/i.test(message),
    )
  ) {
    return "MongoDB network connection failed; check Atlas network access and DNS.";
  }

  return "MongoDB connection failed; error details were suppressed.";
}

export async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) {
    throw new MongoConnectionError("MONGO_URI is not configured.");
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });
    return mongoose.connection;
  } catch (connectionError) {
    throw new MongoConnectionError(getSafeMongoErrorMessage(connectionError));
  }
}

export async function disconnectDB() {
  await mongoose.disconnect();
}

import assert from "node:assert/strict";
import test from "node:test";
import { getMongoUriVariableName } from "../config/env.js";
import {
  connectDB,
  getDatabaseStatus,
  getSafeMongoErrorMessage,
} from "../config/db.js";

test("connectDB rejects a missing MONGO_URI safely", async () => {
  await assert.rejects(
    () => connectDB(""),
    /MONGO_URI is not configured/,
  );
});

test("database status starts disconnected", () => {
  assert.equal(getDatabaseStatus(), "disconnected");
});

test("MONGO_URI takes precedence and MONGODB_URI is an explicit legacy alias", () => {
  assert.equal(getMongoUriVariableName({ MONGO_URI: "primary" }), "MONGO_URI");
  assert.equal(
    getMongoUriVariableName({ MONGO_URI: " ", MONGODB_URI: "legacy" }),
    "MONGODB_URI",
  );
  assert.equal(getMongoUriVariableName({}), null);
});

test("connection errors are classified without exposing raw details", () => {
  const error = Object.assign(new Error("mongodb+srv://user:secret@example.com"), {
    name: "MongoServerSelectionError",
    cause: Object.assign(new Error("lookup failed"), { code: "ENOTFOUND" }),
  });

  const safeMessage = getSafeMongoErrorMessage(error);

  assert.match(safeMessage, /hostname could not be resolved/);
  assert.doesNotMatch(safeMessage, /secret|mongodb\+srv|example\.com/);
});

test("connection errors distinguish authentication and DNS failures safely", () => {
  const authError = Object.assign(
    new Error("Authentication failed for mongodb://user:secret@example.com"),
    { code: 18 },
  );
  const dnsError = new Error("querySrv ENOTFOUND _mongodb._tcp.example.com");

  assert.equal(
    getSafeMongoErrorMessage(authError),
    "MongoDB rejected authentication credentials.",
  );
  assert.match(getSafeMongoErrorMessage(dnsError), /hostname could not be resolved/);
  assert.doesNotMatch(getSafeMongoErrorMessage(dnsError), /example\.com/);
});

import { randomUUID } from "node:crypto";
import dns from "node:dns/promises";
import mongoose from "mongoose";
import { EnvConfigurationError, loadEnv } from "../config/env.js";
import {
  connectDB,
  disconnectDB,
  getSafeMongoErrorMessage,
  MongoConnectionError,
} from "../config/db.js";

let temporaryCollection;
let verificationSucceeded = false;
let cleanupSucceeded = true;

async function verifyDns(uri) {
  const scheme = uri.match(/^mongodb(\+srv)?:\/\//i);
  if (!scheme?.[1]) {
    return;
  }

  const authority = uri.slice(scheme[0].length).split(/[/?#]/, 1)[0];
  const hostname = authority.slice(authority.lastIndexOf("@") + 1).split(":", 1)[0];
  if (!hostname) {
    throw new MongoConnectionError("MongoDB URI is invalid; check its format.");
  }

  await dns.resolveSrv(`_mongodb._tcp.${hostname}`);
}

try {
  const uriVariableName = loadEnv();
  if (uriVariableName === "MONGODB_URI") {
    console.warn("MONGODB_URI is supported as a legacy alias; rename it to MONGO_URI.");
  }
  await verifyDns(process.env.MONGO_URI);
  await connectDB();

  const database = mongoose.connection.db;
  const collectionName = `opspulse_verify_${randomUUID().replaceAll("-", "")}`;
  await database.createCollection(collectionName);
  temporaryCollection = database.collection(collectionName);

  const testRecord = {
    _id: randomUUID(),
    purpose: "temporary OpsPulse connectivity verification",
  };
  await temporaryCollection.insertOne(testRecord);

  const storedRecord = await temporaryCollection.findOne({ _id: testRecord._id });
  if (!storedRecord || storedRecord.purpose !== testRecord.purpose) {
    throw new Error("MongoDB temporary read/write verification failed.");
  }

  verificationSucceeded = true;
} catch (error) {
  console.error("MongoDB Atlas verification failed.");
  if (error instanceof EnvConfigurationError || error instanceof MongoConnectionError) {
    console.error(error.message);
  } else {
    console.error(getSafeMongoErrorMessage(error));
  }
  process.exitCode = 1;
} finally {
  if (temporaryCollection) {
    try {
      await temporaryCollection.drop();
    } catch (error) {
      cleanupSucceeded = false;
      process.exitCode = 1;
      console.error("Temporary verification collection cleanup failed.");
      console.error(getSafeMongoErrorMessage(error));
    }
  }

  try {
    await disconnectDB();
  } catch {
    cleanupSucceeded = false;
    process.exitCode = 1;
    console.error("MongoDB disconnect failed after verification.");
  }
}

if (verificationSucceeded && cleanupSucceeded && process.exitCode !== 1) {
  console.log("MongoDB Atlas connection and temporary read/write verification passed; test collection removed.");
}

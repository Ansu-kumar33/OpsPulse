import assert from "node:assert/strict";
import test from "node:test";
import { app } from "../app.js";

test("health endpoint reports API and database status separately", async () => {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));

  try {
    const address = server.address();
    const response = await fetch(`http://127.0.0.1:${address.port}/api/health`);
    const body = await response.json();

    assert.equal(response.status, 503);
    assert.equal(body.api, "ok");
    assert.equal(body.database, "disconnected");
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { performance } from "node:perf_hooks";
import { createApp } from "../app.js";
import { createDatabase } from "../database.js";

const database = createDatabase(":memory:");
const app = createApp({ database });

afterAll(() => {
  database.close();
});

describe("API request delay", () => {
  it("waits at least five seconds before responding by default", async () => {
    const startedAt = performance.now();
    await request(app).get("/api/health").expect(200);
    expect(performance.now() - startedAt).toBeGreaterThanOrEqual(4900);
  }, 8000);
});

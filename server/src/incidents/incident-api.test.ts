import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type Database from "better-sqlite3";
import { createApp } from "../app.js";
import { createDatabase } from "../database.js";

describe("incident API", () => {
  let database: Database.Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    database = createDatabase(":memory:");
    app = createApp({ database, delayMs: 0 });
  });

  afterEach(() => {
    database.close();
  });

  it("creates incidents with Open status and reports unresolved count", async () => {
    const response = await request(app)
      .post("/api/incidents")
      .send({
        intersectionName: "Main St & 1st Ave",
        description: "Traffic signal is not working.",
        severity: "High"
      })
      .expect(201);

    expect(response.body).toMatchObject({
      intersectionName: "Main St & 1st Ave",
      severity: "High",
      status: "Open"
    });

    const list = await request(app).get("/api/incidents").expect(200);
    expect(list.body.incidents).toHaveLength(1);
    expect(list.body.unresolvedCount).toBe(1);
  });

  it("rejects invalid and empty updates without changing stored data", async () => {
    const created = await request(app).post("/api/incidents").send({
      intersectionName: "Broadway",
      description: "Crash in the intersection.",
      severity: "Medium"
    });

    await request(app).post("/api/incidents").send({
      intersectionName: " ",
      description: "No intersection name.",
      severity: "Urgent"
    }).expect(400);

    await request(app).patch(`/api/incidents/${created.body.id}`).send({}).expect(400);
    await request(app).patch(`/api/incidents/${created.body.id}`).send({ status: "Closed" }).expect(400);

    const list = await request(app).get("/api/incidents").expect(200);
    expect(list.body.incidents[0].severity).toBe("Medium");
    expect(list.body.incidents[0].status).toBe("Open");
  });

  it("returns 413 when the JSON request body exceeds the configured limit", async () => {
    const response = await request(app)
      .post("/api/incidents")
      .send({
        intersectionName: "Main St",
        description: "x".repeat(40_000),
        severity: "Low"
      })
      .expect(413);

    expect(response.body.error.message).toBe("Request body exceeds the 32 KB limit.");
  });

  it("filters the list while keeping unresolved count global", async () => {
    const first = await request(app).post("/api/incidents").send({
      intersectionName: "First & Main",
      description: "Signal outage.",
      severity: "High"
    });
    const second = await request(app).post("/api/incidents").send({
      intersectionName: "Second & Main",
      description: "Road debris.",
      severity: "Low"
    });
    await request(app).patch(`/api/incidents/${second.body.id}`).send({ status: "Resolved" });

    const filtered = await request(app)
      .get("/api/incidents?severity=High&status=Open")
      .expect(200);

    expect(filtered.body.incidents.map((incident: { id: string }) => incident.id)).toEqual([first.body.id]);
    expect(filtered.body.unresolvedCount).toBe(1);
    await request(app).get("/api/incidents?status=Invalid").expect(400);
  });

  it("updates incidents and returns 404 for missing records", async () => {
    const created = await request(app).post("/api/incidents").send({
      intersectionName: "Oak & Pine",
      description: "Blocked lane.",
      severity: "Low"
    });

    const updated = await request(app)
      .patch(`/api/incidents/${created.body.id}`)
      .send({ status: "In Progress", description: "One lane remains blocked." })
      .expect(200);

    expect(updated.body.status).toBe("In Progress");
    expect(updated.body.description).toBe("One lane remains blocked.");
    await request(app).patch("/api/incidents/00000000-0000-4000-8000-000000000000")
      .send({ status: "Resolved" }).expect(404);
    await request(app).patch("/api/incidents/not-a-uuid").send({ status: "Resolved" }).expect(400);
  });

  it("deletes incidents and reports missing records", async () => {
    const created = await request(app).post("/api/incidents").send({
      intersectionName: "River & Bridge",
      description: "Flooding.",
      severity: "Medium"
    });

    await request(app).delete(`/api/incidents/${created.body.id}`).expect(204);
    await request(app).delete(`/api/incidents/${created.body.id}`).expect(404);
    const list = await request(app).get("/api/incidents").expect(200);
    expect(list.body.incidents).toHaveLength(0);
    expect(list.body.unresolvedCount).toBe(0);
  });
});

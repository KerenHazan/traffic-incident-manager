import express, { type ErrorRequestHandler } from "express";
import type Database from "better-sqlite3";
import { createDatabase } from "./database.js";
import { IncidentRepository } from "./incidents/incident-repository.js";
import { createIncidentRouter } from "./incidents/incident-routes.js";

interface AppOptions {
  database?: Database.Database;
  delayMs?: number;
}

function delayRequests(delayMs: number): express.RequestHandler {
  return (_request, _response, next) => {
    setTimeout(next, delayMs);
  };
}

const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error?.name === "ZodError") {
    response.status(400).json({
      error: {
        message: "Invalid request data.",
        details: error.issues
      }
    });
    return;
  }

  if (error?.type === "entity.too.large") {
    response.status(413).json({
      error: { message: "Request body exceeds the 32 KB limit." }
    });
    return;
  }

  if (error instanceof SyntaxError && "status" in error && error.status === 400) {
    response.status(400).json({ error: { message: "Request body must be valid JSON." } });
    return;
  }

  console.error("Unhandled API error:", error);
  response.status(500).json({ error: { message: "An unexpected server error occurred." } });
};

export function createApp(options: AppOptions = {}): express.Express {
  const database = options.database ?? createDatabase();
  const repository = new IncidentRepository(database);
  const app = express();

  app.use("/api", delayRequests(options.delayMs ?? 5000));
  app.use(express.json({ limit: "32kb" }));
  app.get("/api/health", (_request, response) => response.json({ status: "ok" }));
  app.use("/api/incidents", createIncidentRouter(repository));
  app.use("/api", (_request, response) => {
    response.status(404).json({ error: { message: "API endpoint not found." } });
  });
  app.use(errorHandler);

  return app;
}

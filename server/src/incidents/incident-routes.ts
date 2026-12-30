import { Router } from "express";
import { IncidentRepository } from "./incident-repository.js";
import {
  createIncidentSchema,
  incidentFilterSchema,
  incidentIdSchema,
  updateIncidentSchema
} from "./validation.js";

export function createIncidentRouter(repository: IncidentRepository): Router {
  const router = Router();

  router.get("/", (request, response) => {
    const filters = incidentFilterSchema.parse(request.query);
    response.json({
      incidents: repository.list(filters),
      unresolvedCount: repository.countUnresolved()
    });
  });

  router.post("/", (request, response) => {
    const input = createIncidentSchema.parse(request.body);
    response.status(201).json(repository.create(input));
  });

  router.patch("/:id", (request, response) => {
    const id = incidentIdSchema.parse(request.params.id);
    const input = updateIncidentSchema.parse(request.body);
    const incident = repository.update(id, input);
    if (!incident) {
      response.status(404).json({ error: { message: "Incident not found." } });
      return;
    }
    response.json(incident);
  });

  router.delete("/:id", (request, response) => {
    const id = incidentIdSchema.parse(request.params.id);
    if (!repository.delete(id)) {
      response.status(404).json({ error: { message: "Incident not found." } });
      return;
    }
    response.status(204).end();
  });

  return router;
}

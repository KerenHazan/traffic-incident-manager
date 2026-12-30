import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { Incident } from "./types";

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  } as Response;
}

function incident(id = "incident-1"): Incident {
  return {
    id,
    intersectionName: "Oak & Pine",
    description: "Traffic signal is out.",
    severity: "High",
    status: "Open",
    createdAt: "2026-12-30T10:00:00.000Z",
    updatedAt: "2026-12-30T10:00:00.000Z"
  };
}

function listResponse(incidents: Incident[] = [], unresolvedCount = incidents.length) {
  return { incidents, unresolvedCount };
}

describe("incident dashboard", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("loads incidents and reflects the unresolved total", async () => {
    vi.mocked(fetch).mockResolvedValue(response(listResponse([incident()], 1)));
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Oak & Pine" })).toBeInTheDocument();
    expect(screen.getByText("UNRESOLVED INCIDENTS").parentElement).toHaveTextContent("1");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("prevents duplicate submissions and shows progress while creating", async () => {
    let resolveCreate!: (value: Response) => void;
    const createResponse = new Promise<Response>((resolve) => {
      resolveCreate = resolve;
    });
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(listResponse()))
      .mockReturnValueOnce(createResponse)
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: /Report incident/ }));
    await user.type(screen.getByLabelText("Intersection"), "Oak & Pine");
    await user.type(screen.getByLabelText("Description"), "Traffic signal is out.");

    const form = screen.getByRole("button", { name: "Create incident" }).closest("form");
    expect(form).not.toBeNull();
    fireEvent.submit(form!);
    fireEvent.submit(form!);

    expect(await screen.findByRole("button", { name: "Saving..." })).toBeDisabled();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(vi.mocked(fetch).mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(1);

    resolveCreate(response(incident(), 201));
    expect(await screen.findByRole("heading", { name: "Oak & Pine" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("UNRESOLVED INCIDENTS").parentElement).toHaveTextContent("1"));
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("updates status and unresolved count from the mutation response without reloading", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(listResponse([incident()], 1)))
      .mockResolvedValueOnce(response({ ...incident(), status: "Resolved" }));
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { name: "Oak & Pine" });

    await user.selectOptions(screen.getByLabelText("Status for Oak & Pine"), "Resolved");

    await waitFor(() => expect(screen.getByLabelText("Status for Oak & Pine")).toHaveValue("Resolved"));
    expect(screen.getByText("UNRESOLVED INCIDENTS").parentElement).toHaveTextContent("0");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("shows API failures and recovers when retry succeeds", async () => {
    let resolveRetry!: (value: Response) => void;
    const retryResponse = new Promise<Response>((resolve) => {
      resolveRetry = resolve;
    });
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ error: { message: "Service temporarily unavailable." } }, 503))
      .mockReturnValueOnce(retryResponse);
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Service temporarily unavailable.");
    expect(screen.getByRole("heading", { name: "Incidents unavailable" })).toBeInTheDocument();
    expect(screen.queryByText("No incidents reported")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("Loading incidents...")).toBeInTheDocument();
    expect(screen.queryByText("No incidents reported")).not.toBeInTheDocument();
    await act(async () => resolveRetry(response(listResponse([incident()], 1))));
    expect(await screen.findByRole("heading", { name: "Oak & Pine" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps mutation errors distinct from list retry actions", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(listResponse()))
      .mockResolvedValueOnce(response({ error: { message: "Could not save this incident." } }, 500));
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Report incident" }));
    await user.type(screen.getByLabelText("Intersection"), "Oak & Pine");
    await user.type(screen.getByLabelText("Description"), "Signal outage.");
    await user.click(screen.getByRole("button", { name: "Create incident" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save this incident.");
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Intersection")).toHaveValue("Oak & Pine");
  });

  it("sends selected severity and status filters to the API", async () => {
    vi.mocked(fetch).mockResolvedValue(response(listResponse()));
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("No incidents reported");

    await user.selectOptions(screen.getByLabelText("Filter by severity"), "High");
    await user.selectOptions(screen.getByLabelText("Filter by status"), "Open");

    await waitFor(() => expect(fetch).toHaveBeenLastCalledWith(
      "/api/incidents?severity=High&status=Open",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    ));
  });

  it("ignores an older filter response that arrives after a newer one", async () => {
    let resolveHigh!: (value: Response) => void;
    let resolveHighAndOpen!: (value: Response) => void;
    const highResponse = new Promise<Response>((resolve) => { resolveHigh = resolve; });
    const highAndOpenResponse = new Promise<Response>((resolve) => { resolveHighAndOpen = resolve; });
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(listResponse()))
      .mockReturnValueOnce(highResponse)
      .mockReturnValueOnce(highAndOpenResponse);
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("No incidents reported");

    await user.selectOptions(screen.getByLabelText("Filter by severity"), "High");
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await user.selectOptions(screen.getByLabelText("Filter by status"), "Open");
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));

    const latest = { ...incident("latest"), intersectionName: "Latest result" };
    await act(async () => resolveHighAndOpen(response(listResponse([latest], 1))));
    expect(await screen.findByRole("heading", { name: "Latest result" })).toBeInTheDocument();

    const stale = { ...incident("stale"), intersectionName: "Stale result" };
    await act(async () => resolveHigh(response(listResponse([stale], 1))));
    expect(screen.queryByRole("heading", { name: "Stale result" })).not.toBeInTheDocument();
  });

  it("validates required fields before sending a create request", async () => {
    vi.mocked(fetch).mockResolvedValue(response(listResponse()));
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Report incident" }));
    await user.click(screen.getByRole("button", { name: "Create incident" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Enter an intersection name and incident description.");
    expect(vi.mocked(fetch).mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(0);
  });
});

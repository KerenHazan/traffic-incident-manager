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
      .mockReturnValueOnce(createResponse);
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

  it("filters the loaded incidents immediately without blocking on another request", async () => {
    const highOpen = incident("high-open");
    const lowResolved: Incident = {
      ...incident("low-resolved"),
      intersectionName: "Low & Pine",
      severity: "Low",
      status: "Resolved"
    };
    vi.mocked(fetch).mockResolvedValue(response(listResponse([highOpen, lowResolved], 1)));
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { name: "Oak & Pine" });
    expect(screen.getByRole("heading", { name: "Low & Pine" })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Filter by severity"), "High");
    await user.selectOptions(screen.getByLabelText("Filter by status"), "Open");

    expect(screen.getByRole("heading", { name: "Oak & Pine" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Low & Pine" })).not.toBeInTheDocument();
    expect(screen.getByText("CURRENT VIEW").parentElement).toHaveTextContent("1 reported");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("allows independent incident updates while locking only the active incident", async () => {
    const first = incident("first");
    const second: Incident = {
      ...incident("second"),
      intersectionName: "Cedar & Pine",
      severity: "Low"
    };
    let resolveFirst!: (value: Response) => void;
    let resolveSecond!: (value: Response) => void;
    const firstResponse = new Promise<Response>((resolve) => { resolveFirst = resolve; });
    const secondResponse = new Promise<Response>((resolve) => { resolveSecond = resolve; });
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(listResponse([first, second], 2)))
      .mockReturnValueOnce(firstResponse)
      .mockReturnValueOnce(secondResponse);
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { name: "Oak & Pine" });

    const firstStatus = screen.getByLabelText("Status for Oak & Pine");
    const secondStatus = screen.getByLabelText("Status for Cedar & Pine");
    await user.selectOptions(firstStatus, "In Progress");
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(firstStatus).toBeDisabled();
    expect(secondStatus).toBeEnabled();
    expect(screen.getByLabelText("Filter by severity")).toBeEnabled();
    await user.selectOptions(screen.getByLabelText("Filter by status"), "Open");
    expect(fetch).toHaveBeenCalledTimes(2);

    await user.selectOptions(secondStatus, "Resolved");
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    expect(secondStatus).toBeDisabled();

    await act(async () => resolveSecond(response({ ...second, status: "Resolved" })));
    await user.selectOptions(screen.getByLabelText("Filter by status"), "");
    await waitFor(() => expect(screen.getByLabelText("Status for Cedar & Pine")).toHaveValue("Resolved"));
    await act(async () => resolveFirst(response({ ...first, status: "In Progress" })));
    await waitFor(() => expect(screen.getByLabelText("Status for Oak & Pine")).toHaveValue("In Progress"));
    expect(screen.getByText("UNRESOLVED INCIDENTS").parentElement).toHaveTextContent("1");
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

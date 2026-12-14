import { describe, expect, it } from "vitest";
import { changedFields, groupAudit, matchesAudit, showValue } from "@/lib/vo/audit";
import type { VoAuditEntry } from "@/lib/vo/types";

const entry = (over: Partial<VoAuditEntry>): VoAuditEntry => ({
  id: crypto.randomUUID(),
  request_id: null,
  actor_id: null,
  actor_name: null,
  actor_role: null,
  action: "update vo_teams",
  table_name: "vo_teams",
  row_id: "t1",
  op: "UPDATE",
  before: null,
  after: null,
  created_at: "2027-01-04T20:00:00Z",
  ...over,
});

describe("changedFields", () => {
  it("lists only what changed, skipping updated_at and version", () => {
    expect(
      changedFields(
        { name: "A", colour: "#fff", updated_at: "1", version: 1 },
        { name: "B", colour: "#fff", updated_at: "2", version: 2 }
      )
    ).toEqual([{ field: "name", before: "A", after: "B" }]);
  });

  it("an insert lists every field it set", () => {
    expect(changedFields(null, { amount: 3 })).toEqual([{ field: "amount", before: null, after: 3 }]);
  });

  it("compares objects by value", () => {
    expect(changedFields({ steps: [{ g: 1 }] }, { steps: [{ g: 1 }] })).toEqual([]);
  });
});

describe("groupAudit", () => {
  it("rows from one request read as one entry", () => {
    const groups = groupAudit([
      entry({ request_id: "r1", action: "Draft move", table_name: "vo_drafts" }),
      entry({ request_id: "r1", action: "Draft move", table_name: "vo_spins" }),
      entry({ request_id: "r2", action: "Add points", table_name: "vo_points" }),
      entry({ action: "by hand" }),
    ]);
    expect(groups.map((g) => [g.action, g.rows.length])).toEqual([
      ["Draft move", 2],
      ["Add points", 1],
      ["by hand", 1],
    ]);
  });
});

describe("matchesAudit", () => {
  const [g] = groupAudit([
    entry({ action: "Rename team", actor_name: "Sam", actor_role: "captain", before: { name: "A" }, after: { name: "Koalas" } }),
  ]);

  it("searches the action, the actor and the values", () => {
    expect(matchesAudit(g, "rename", "all")).toBe(true);
    expect(matchesAudit(g, "sam", "all")).toBe(true);
    expect(matchesAudit(g, "koalas", "all")).toBe(true);
    expect(matchesAudit(g, "points", "all")).toBe(false);
  });

  it("filters by who acted", () => {
    expect(matchesAudit(g, "", "captain")).toBe(true);
    expect(matchesAudit(g, "", "admin")).toBe(false);
    expect(matchesAudit(g, "", "none")).toBe(false);
  });
});

it("showValue keeps values to one line", () => {
  expect(showValue(null)).toBe("—");
  expect(showValue("x".repeat(100), 10)).toBe("xxxxxxxxx…");
});

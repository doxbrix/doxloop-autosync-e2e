import assert from "node:assert/strict";
import test from "node:test";
import { validateCreateTask, validateListTaskFilters } from "../src/validation.js";

test("accepts critical priority for creation and listing", () => {
  const task = validateCreateTask({ title: "Restore payment processing", priority: "critical" });
  assert.equal(task.priority, "critical");

  const filters = validateListTaskFilters(new URLSearchParams("priority=critical"));
  assert.equal(filters.priority, "critical");
});

test("accepts bulk priority for low-urgency batch work", () => {
  const task = validateCreateTask({ title: "Rebuild search index", priority: "bulk" });
  assert.equal(task.priority, "bulk");

  const filters = validateListTaskFilters(new URLSearchParams("priority=bulk"));
  assert.equal(filters.priority, "bulk");
});

test("accepts low priority for deferrable work", () => {
  const task = validateCreateTask({ title: "Warm the report cache", priority: "low" });
  assert.equal(task.priority, "low");

  const filters = validateListTaskFilters(new URLSearchParams("priority=low"));
  assert.equal(filters.priority, "low");
});

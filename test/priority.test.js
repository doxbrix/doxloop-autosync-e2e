import assert from "node:assert/strict";
import test from "node:test";
import { validateCreateTask, validateListTaskFilters } from "../src/validation.js";

test("accepts critical priority for creation and listing", () => {
  const task = validateCreateTask({ title: "Restore payment processing", priority: "critical" });
  assert.equal(task.priority, "critical");

  const filters = validateListTaskFilters(new URLSearchParams("priority=critical"));
  assert.equal(filters.priority, "critical");
});

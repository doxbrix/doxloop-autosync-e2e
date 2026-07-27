import test from "node:test";
import assert from "node:assert/strict";
import { validateCreateTask } from "../src/validation.js";

test("accepts task titles up to 160 characters", () => {
  const title = "x".repeat(160);
  assert.equal(validateCreateTask({ title }).title, title);
});

test("rejects task titles longer than 160 characters", () => {
  assert.throws(
    () => validateCreateTask({ title: "x".repeat(161) }),
    (error) => error.code === "invalid_task" && error.details.title.includes("160"),
  );
});

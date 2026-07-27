import test from "node:test";
import assert from "node:assert/strict";
import { validateCreateTask } from "../src/validation.js";

test("accepts task titles up to 200 characters", () => {
  const title = "x".repeat(200);
  assert.equal(validateCreateTask({ title }).title, title);
});

test("rejects task titles longer than 200 characters", () => {
  assert.throws(
    () => validateCreateTask({ title: "x".repeat(201) }),
    (error) => error.code === "invalid_task" && error.details.title.includes("200"),
  );
});

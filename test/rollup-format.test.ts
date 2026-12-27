import assert from "node:assert/strict";
import { test } from "node:test";
import { rollupConfig, rollupNumberFormat } from "../electron/renderer/rollup-model.js";

test("rollupNumberFormat applies only to numeric rollup aggregates with config.number", () => {
  const cfg = (aggregate: string, number?: any) => ({
    field_type: "rollup",
    config: { prop_type: "rollup", rollup: { relation: "rel", direction: "forward", aggregate, target_field: "points" }, ...(number ? { number } : {}) },
  });
  assert.equal(rollupConfig(cfg("sum"))?.aggregate, "sum");
  const nf = { decimals: 0, prefix: "$", thousands: true };
  assert.deepEqual(rollupNumberFormat(cfg("sum", nf)), nf);
  assert.deepEqual(rollupNumberFormat(cfg("avg", nf)), nf);
  assert.deepEqual(rollupNumberFormat(cfg("count", nf)), nf);
  assert.equal(rollupNumberFormat(cfg("list", nf)), null);
  assert.equal(rollupNumberFormat(cfg("sum")), null);
  assert.equal(rollupNumberFormat({ field_type: "rollup", config: { prop_type: "rollup" } }), null);
});

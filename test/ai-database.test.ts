import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeDatabasePlan, normalizeAddColumnArgs } from "../electron/ai-database.js";

test("database plan builds sensible typed phone properties and normalizes row values", () => {
  const plan = normalizeDatabasePlan({
    titleColumnLabel: "Phone name",
    columns: [
      { key: "brand", label: "Brand", type: "select" },
      { key: "url", label: "URL", type: "url" },
      { key: "price", label: "Price", type: "number", number: { decimals: 0, prefix: "$" } },
    ],
    rows: [
      { title: "Google Pixel 11 Pro", brand: "Google", url: "https://example.com/pixel", price: 999 },
      { title: "Apple iPhone 18 Pro", brand: "Apple", url: "www.example.com/iphone", price: "$1,099" },
      { title: "Samsung Galaxy S26 Ultra", brand: "Samsung", url: "https://example.com/samsung", price: 1299 },
    ],
  });
  assert.equal(plan.titleColumnLabel, "Phone name");
  assert.deepEqual(plan.columns.map((c: any) => [c.key, c.label, c.type, c.field_type]), [
    ["brand", "Brand", "select", "scalar"],
    ["url", "URL", "url", "scalar"],
    ["price", "Price", "number", "scalar"],
  ]);
  const brand = plan.columns.find((c: any) => c.key === "brand")!;
  assert.equal(brand.config.prop_type, "select");
  assert.deepEqual(brand.config.options.map((o: any) => o.name), ["Google", "Apple", "Samsung"]);
  assert.ok(brand.config.options.every((o: any) => typeof o.color === "string" && o.color));
  const url = plan.columns.find((c: any) => c.key === "url")!;
  assert.equal(url.config.prop_type, "url");
  const price = plan.columns.find((c: any) => c.key === "price")!;
  assert.equal(price.config.prop_type, "number");
  assert.equal(price.config.number.decimals, 0);
  assert.equal(price.config.number.prefix, "$");
  assert.equal(price.config.number.thousands, true);
  assert.deepEqual(plan.rows.map((r: any) => r.title), ["Google Pixel 11 Pro", "Apple iPhone 18 Pro", "Samsung Galaxy S26 Ultra"]);
  assert.deepEqual(plan.rows.map((r: any) => r.price), [999, 1099, 1299]);
  assert.deepEqual(plan.rows.map((r: any) => r.brand), ["Google", "Apple", "Samsung"]);
  assert.equal(plan.rows[1]!.url, "https://www.example.com/iphone");
});

test("database plan infers property types from names when types are omitted and maps title aliases", () => {
  const plan = normalizeDatabasePlan({
    columns: ["Phone name", "Brand", "URL", "Price"],
    rows: [
      { "Phone name": "Pixel 11 Pro", Brand: "Google", URL: "https://example.com/pixel", Price: "$999" },
      { "Phone name": "iPhone 18", Brand: "Apple", URL: "https://example.com/iphone", Price: "$1,099" },
    ],
  });
  assert.equal(plan.titleColumnLabel, "Phone name");
  assert.deepEqual(plan.columns.map((c: any) => [c.key, c.type]), [["brand", "select"], ["url", "url"], ["price", "number"]]);
  const price = plan.columns.find((c: any) => c.key === "price")!;
  assert.equal(price.config.number.prefix, "$");
  assert.equal(price.config.number.decimals, 0);
  assert.deepEqual(plan.rows.map((r: any) => r.title), ["Pixel 11 Pro", "iPhone 18"]);
  assert.deepEqual(plan.rows.map((r: any) => r.price), [999, 1099]);
  assert.deepEqual(plan.rows.map((r: any) => r.brand), ["Google", "Apple"]);
});

test("database plan recognises an explicit title column in columns and avoids creating a duplicate", () => {
  const plan = normalizeDatabasePlan({
    columns: [
      { key: "phone_name", label: "Phone name", type: "title" },
      { key: "brand", label: "Brand", type: "select", options: [{ name: "Google", color: "blue" }, "Apple"] },
      { key: "price", label: "Price", type: "number" },
    ],
    rows: [
      { phone_name: "Pixel 11 Pro", brand: "Google", price: 999.5 },
      { phone_name: "iPhone 18", brand: "Apple", price: "1,099.50" },
    ],
  });
  assert.equal(plan.titleColumnLabel, "Phone name");
  assert.deepEqual(plan.columns.map((c: any) => c.key), ["brand", "price"]);
  const brand = plan.columns.find((c: any) => c.key === "brand")!;
  assert.deepEqual(brand.config.options.map((o: any) => o.name), ["Google", "Apple"]);
  assert.equal(brand.config.options[0].color, "blue");
  assert.equal(brand.config.options[1].color, "brown");
  const price = plan.columns.find((c: any) => c.key === "price")!;
  assert.equal(price.config.number.decimals, 2);
  assert.deepEqual(plan.rows.map((r: any) => r.price), [999.5, 1099.5]);
});

test("add_column arguments get normalized field types and configs for sensible properties", () => {
  const brand = normalizeAddColumnArgs({
    tableId: "T1", key: "brand", label: "Brand", prop_type: "select", options: ["Google", "Apple"],
  });
  assert.equal(brand.field_type, "scalar");
  assert.equal(brand.config.prop_type, "select");
  assert.deepEqual(brand.config.options.map((o: any) => o.name), ["Google", "Apple"]);
  const price = normalizeAddColumnArgs({
    tableId: "T1", key: "price", label: "Price", prop_type: "number", number: { decimals: 0, prefix: "$" },
  });
  assert.equal(price.field_type, "scalar");
  assert.equal(price.config.prop_type, "number");
  assert.equal(price.config.number.prefix, "$");
  const link = normalizeAddColumnArgs({ tableId: "T1", key: "url", label: "URL" });
  assert.equal(link.config.prop_type, "url");
  assert.equal(link.field_type, "scalar");
  const tags = normalizeAddColumnArgs({ tableId: "T1", key: "tags", label: "Tags", prop_type: "multi_select", options: ["5G", "Foldable"] });
  assert.equal(tags.field_type, "set");
  assert.equal(tags.config.prop_type, "multi_select");
});

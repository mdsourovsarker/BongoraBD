import assert from "node:assert/strict";
import test from "node:test";
import { exportPublicReviews } from "../tools/export_catalog.mjs";
import { orderCategories } from "../tools/migration_tools.mjs";

test("catalog export excludes customer review identities and text by default", () => {
  let queried = false;
  const database = {
    prepare() {
      queried = true;
      return {
        all() {
          return [{ fullname: "Customer Name", body: "Personal review text" }];
        },
      };
    },
  };

  assert.deepEqual(exportPublicReviews(database), []);
  assert.equal(queried, false);

  assert.deepEqual(exportPublicReviews(database, true), [
    { fullname: "Customer Name", body: "Personal review text" },
  ]);
  assert.equal(queried, true);
});

test("catalog import orders parent categories before children", () => {
  const categories = [
    { id: 3, name: "Child", parent_id: 2 },
    { id: 2, name: "Parent", parent_id: 1 },
    { id: 1, name: "Root", parent_id: null },
  ];

  assert.deepEqual(orderCategories(categories).map(({ id }) => id), [1, 2, 3]);
  assert.throws(
    () => orderCategories([{ id: 1, parent_id: 2 }, { id: 2, parent_id: 1 }]),
    /cycle/,
  );
  assert.throws(
    () => orderCategories([{ id: 1, parent_id: 9 }]),
    /Missing parent category 9/,
  );
});

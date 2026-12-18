const request = require("supertest");
const app = require("../app");
const WhereClause = require("../utils/whereClause");
const { connect, clear, close, makeUser, makeProduct, bearer } = require("./helpers");

beforeAll(connect);
afterEach(clear);
afterAll(close);

let user;
let auth;

beforeEach(async () => {
  user = await makeUser();
  auth = await bearer(user);
  await makeProduct(user, { name: "Budget Tee", price: 300, ratings: 3 });
  await makeProduct(user, { name: "Classic Tee", price: 900, ratings: 4.5 });
  await makeProduct(user, { name: "Premium Hoodie", price: 1500, ratings: 4, category: "hoodies" });
});

const names = async (query) => {
  const res = await request(app).get(`/api/v1/products?${query}`).set("Authorization", auth);
  expect(res.status).toBe(200);
  return res.body.products.map((p) => p.name).sort();
};

describe("product filters", () => {
  it("keeps products inside a price range", async () => {
    expect(await names("price[gte]=500&price[lte]=1000")).toEqual(["Classic Tee"]);
  });

  it("keeps products at or above a rating", async () => {
    expect(await names("ratings[gte]=4")).toEqual(["Classic Tee", "Premium Hoodie"]);
  });

  it("supports strict gt and lt", async () => {
    expect(await names("price[gt]=300&price[lt]=1500")).toEqual(["Classic Tee"]);
  });

  it("combines a price filter with search and category", async () => {
    expect(await names("search=tee&price[gte]=500")).toEqual(["Classic Tee"]);
    expect(await names("category=hoodies&ratings[gte]=4")).toEqual(["Premium Hoodie"]);
  });

  it("counts only the filtered products in filteredProductsCount", async () => {
    const res = await request(app)
      .get("/api/v1/products?price[lte]=1000")
      .set("Authorization", auth);
    expect(res.body.filteredProductsCount).toBe(2);
    expect(res.body.totalProductsCount).toBe(3);
  });
});

describe("WhereClause.filter", () => {
  it("turns gte, lte, gt and lt into MongoDB operators and drops search and paging keys", () => {
    let conditions;
    const base = { find: (c) => ((conditions = c), base) };

    new WhereClause(base, {
      search: "tee",
      page: "2",
      limit: "5",
      category: "hoodies",
      price: { gte: "500", lte: "1000" },
      ratings: { gt: "3", lt: "5" },
    }).filter();

    expect(conditions).toEqual({
      category: "hoodies",
      price: { $gte: "500", $lte: "1000" },
      ratings: { $gt: "3", $lt: "5" },
    });
  });
});

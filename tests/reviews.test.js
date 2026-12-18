const request = require("supertest");
const mongoose = require("mongoose");
const app = require("../app");
const Product = require("../models/Product");
const { connect, clear, close, makeUser, makeProduct, bearer, expectRefused } = require("./helpers");

beforeAll(connect);
afterEach(clear);
afterAll(close);

let me;
let other;
let auth;

beforeEach(async () => {
  me = await makeUser();
  other = await makeUser({ name: "Other User", email: "other@example.com" });
  auth = await bearer(me);
});

const review = (user, rating, comment) => ({ user: user._id, name: user.name, rating, comment });

const productReviewedByBoth = () =>
  makeProduct(me, {
    reviews: [review(me, 2, "Too small"), review(other, 4, "Great fit")],
    numberOfReviews: 2,
    ratings: 3,
  });

describe("GET /api/v1/reviews/:id", () => {
  it("returns the product's reviews", async () => {
    const product = await productReviewedByBoth();

    const res = await request(app)
      .get(`/api/v1/reviews/${product._id}`)
      .set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body.reviews.map((r) => r.comment)).toEqual(["Too small", "Great fit"]);
  });

  it("refuses a product that does not exist", async () => {
    const missing = new mongoose.Types.ObjectId();
    expectRefused(
      await request(app).get(`/api/v1/reviews/${missing}`).set("Authorization", auth)
    );
  });
});

describe("DELETE /api/v1/review/:id", () => {
  it("removes only the logged-in user's review and recalculates the rating", async () => {
    const product = await productReviewedByBoth();

    const res = await request(app)
      .delete(`/api/v1/review/${product._id}`)
      .set("Authorization", auth);

    expect(res.status).toBe(200);
    const saved = await Product.findById(product._id);
    expect(saved.reviews.map((r) => r.comment)).toEqual(["Great fit"]);
    expect(saved.numberOfReviews).toBe(1);
    expect(saved.ratings).toBe(4);
  });

  it("sets the rating and count to 0 when the last review is removed", async () => {
    const product = await makeProduct(me, {
      reviews: [review(me, 5, "Love it")],
      numberOfReviews: 1,
      ratings: 5,
    });

    const res = await request(app)
      .delete(`/api/v1/review/${product._id}`)
      .set("Authorization", auth);

    expect(res.status).toBe(200);
    const saved = await Product.findById(product._id);
    expect(saved.reviews).toHaveLength(0);
    expect(saved.numberOfReviews).toBe(0);
    expect(saved.ratings).toBe(0);
  });

  it("refuses a product that does not exist", async () => {
    const missing = new mongoose.Types.ObjectId();
    expectRefused(
      await request(app).delete(`/api/v1/review/${missing}`).set("Authorization", auth)
    );
  });
});

describe("PUT /api/v1/review", () => {
  it("refuses a review for a product that does not exist", async () => {
    const res = await request(app)
      .put("/api/v1/review")
      .set("Authorization", auth)
      .send({ productId: new mongoose.Types.ObjectId().toString(), rating: 4, comment: "Nice" });
    expectRefused(res);
  });
});

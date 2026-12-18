jest.mock("cloudinary", () => ({
  v2: {
    config: jest.fn(),
    uploader: {
      upload: jest.fn().mockResolvedValue({
        public_id: "Products/new",
        secure_url: "https://example.com/new.jpg",
      }),
      destroy: jest.fn().mockResolvedValue({ result: "ok" }),
    },
  },
}));

const request = require("supertest");
const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;
const app = require("../app");
const Product = require("../models/Product");
const {
  connect,
  clear,
  close,
  makeUser,
  makeProduct,
  bearer,
  expectRefused,
} = require("./helpers");

beforeAll(connect);
afterEach(async () => {
  await clear();
  jest.clearAllMocks();
});
afterAll(close);

let user;
let auth;

beforeEach(async () => {
  user = await makeUser();
  auth = await bearer(user);
});

describe("product list", () => {
  it("needs a login", async () => {
    expectRefused(await request(app).get("/api/v1/products"));
  });

  it("returns the products with total and filtered counts", async () => {
    await makeProduct(user, { name: "Plain Tee" });
    await makeProduct(user, { name: "Zip Hoodie", category: "hoodies" });

    const res = await request(app).get("/api/v1/products").set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body.products).toHaveLength(2);
    expect(res.body.totalProductsCount).toBe(2);
    expect(res.body.filteredProductsCount).toBe(2);
  });

  it("searches names without caring about case", async () => {
    await makeProduct(user, { name: "Plain Tee" });
    await makeProduct(user, { name: "Zip Hoodie", category: "hoodies" });

    const res = await request(app)
      .get("/api/v1/products?search=HOODIE")
      .set("Authorization", auth);

    expect(res.body.products.map((p) => p.name)).toEqual(["Zip Hoodie"]);
    expect(res.body.filteredProductsCount).toBe(1);
    expect(res.body.totalProductsCount).toBe(2);
  });

  it("shows six products per page", async () => {
    for (let i = 1; i <= 8; i++) await makeProduct(user, { name: `Tee ${i}` });

    const page1 = await request(app).get("/api/v1/products").set("Authorization", auth);
    const page2 = await request(app)
      .get("/api/v1/products?page=2")
      .set("Authorization", auth);

    expect(page1.body.products).toHaveLength(6);
    expect(page2.body.products).toHaveLength(2);
    expect(page2.body.filteredProductsCount).toBe(8);
  });
});

describe("single product", () => {
  it("returns a product by id", async () => {
    const product = await makeProduct(user);

    const res = await request(app)
      .get(`/api/v1/product/${product._id}`)
      .set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body.product.name).toBe("Plain Tee");
  });

  it("refuses an id that does not exist", async () => {
    const missing = new mongoose.Types.ObjectId();
    expectRefused(
      await request(app).get(`/api/v1/product/${missing}`).set("Authorization", auth)
    );
  });
});

describe("reviews", () => {
  it("adds a review and updates the rating and review count", async () => {
    const product = await makeProduct(user);

    const res = await request(app)
      .put("/api/v1/review")
      .set("Authorization", auth)
      .send({ productId: product._id.toString(), rating: 4, comment: "Fits well" });

    expect(res.status).toBe(200);
    const saved = await Product.findById(product._id);
    expect(saved.reviews).toHaveLength(1);
    expect(saved.reviews[0].comment).toBe("Fits well");
    expect(saved.numberOfReviews).toBe(1);
    expect(saved.ratings).toBe(4);
  });

  it("updates the same user's review instead of adding a second one", async () => {
    const product = await makeProduct(user);
    const send = (rating, comment) =>
      request(app)
        .put("/api/v1/review")
        .set("Authorization", auth)
        .send({ productId: product._id.toString(), rating, comment });

    await send(4, "Fits well");
    await send(2, "Shrank in the wash");

    const saved = await Product.findById(product._id);
    expect(saved.reviews).toHaveLength(1);
    expect(saved.reviews[0].comment).toBe("Shrank in the wash");
    expect(saved.ratings).toBe(2);
  });

  it("serves GET /api/v1/reviews/:id behind the login check (the route is mounted)", async () => {
    const product = await makeProduct(user);
    const res = await request(app).get(`/api/v1/reviews/${product._id}`);

    expect(res.status).not.toBe(404);
    expectRefused(res);
  });
});

describe("admin product routes", () => {
  it("lists all products for an admin and refuses a plain user", async () => {
    const admin = await makeUser({ email: "admin@example.com", role: "admin" });
    await makeProduct(admin);

    expectRefused(
      await request(app).get("/api/v1/admin/products").set("Authorization", auth)
    );

    const res = await request(app)
      .get("/api/v1/admin/products")
      .set("Authorization", await bearer(admin));
    expect(res.status).toBe(200);
    expect(res.body.products).toHaveLength(1);
  });

  it("adds a product with its uploaded photo", async () => {
    const admin = await makeUser({ email: "admin@example.com", role: "admin" });

    const res = await request(app)
      .post("/api/v1/admin/product/add")
      .set("Authorization", await bearer(admin))
      .field("name", "Crew Sweatshirt")
      .field("price", "1299")
      .field("description", "Fleece")
      .field("category", "sweatshirts")
      .field("brand", "Acme")
      .field("stock", "5")
      .attach("productPhotos", Buffer.from("fake image"), "front.png");

    expect(res.status).toBe(200);
    expect(cloudinary.uploader.upload).toHaveBeenCalledTimes(1);
    const saved = await Product.findOne({ name: "Crew Sweatshirt" });
    expect(saved.photos[0].secure_url).toBe("https://example.com/new.jpg");
    expect(saved.addedBy.toString()).toBe(admin._id.toString());
  });

  it("deletes a product and its photos", async () => {
    const admin = await makeUser({ email: "admin@example.com", role: "admin" });
    const product = await makeProduct(admin);

    const res = await request(app)
      .delete(`/api/v1/admin/product/${product._id}`)
      .set("Authorization", await bearer(admin));

    expect(res.status).toBe(200);
    expect(await Product.findById(product._id)).toBeNull();
    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith("Products/p1");
  });
});

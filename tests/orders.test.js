jest.mock("cloudinary", () => ({
  v2: { config: jest.fn(), uploader: { upload: jest.fn(), destroy: jest.fn() } },
}));

const request = require("supertest");
const mongoose = require("mongoose");
const app = require("../app");
const Order = require("../models/Order");
const Product = require("../models/Product");
const { connect, clear, close, makeUser, makeProduct, bearer } = require("./helpers");

beforeAll(connect);
afterEach(clear);
afterAll(close);

const makeOrder = (user, product, quantity = 2) =>
  Order.create({
    shippingInfo: {
      address: "1 Main Road",
      city: "Chennai",
      phoneNo: "0000000000",
      postalCode: "600001",
      state: "Tamil Nadu",
      country: "India",
    },
    user: user._id,
    orderItems: [
      { name: product.name, quantity, image: "https://example.com/p1.jpg", price: product.price, product: product._id },
    ],
    taxAmount: 0,
    shippingAmount: 0,
    totalAmount: product.price * quantity,
  });

const makeAdmin = () => makeUser({ name: "Admin", email: "admin@example.com", role: "admin" });

describe("GET /api/v1/order/:id", () => {
  it("returns the order to the customer who placed it", async () => {
    const user = await makeUser();
    const order = await makeOrder(user, await makeProduct(user));

    const res = await request(app).get(`/api/v1/order/${order._id}`).set("Authorization", await bearer(user));

    expect(res.status).toBe(200);
    expect(res.body.order._id).toBe(order._id.toString());
    expect(res.body.order.user.email).toBe("user@example.com");
  });

  it("returns any order to an admin", async () => {
    const user = await makeUser();
    const admin = await makeAdmin();
    const order = await makeOrder(user, await makeProduct(admin));

    const res = await request(app).get(`/api/v1/order/${order._id}`).set("Authorization", await bearer(admin));

    expect(res.status).toBe(200);
  });

  it("refuses another customer with 403", async () => {
    const owner = await makeUser();
    const other = await makeUser({ email: "other@example.com" });
    const order = await makeOrder(owner, await makeProduct(owner));

    const res = await request(app).get(`/api/v1/order/${order._id}`).set("Authorization", await bearer(other));

    expect(res.status).toBe(403);
  });

  it("answers 404 for an id that matches no order", async () => {
    const user = await makeUser();

    const res = await request(app)
      .get(`/api/v1/order/${new mongoose.Types.ObjectId()}`)
      .set("Authorization", await bearer(user));

    expect(res.status).toBe(404);
  });
});

describe("PUT /api/v1/admin/order/:id", () => {
  it("saves a new status without touching stock", async () => {
    const admin = await makeAdmin();
    const product = await makeProduct(admin);
    const order = await makeOrder(admin, product);

    const res = await request(app)
      .put(`/api/v1/admin/order/${order._id}`)
      .set("Authorization", await bearer(admin))
      .send({ orderStatus: "Shipped" });

    expect(res.status).toBe(200);
    expect((await Order.findById(order._id)).orderStatus).toBe("Shipped");
    expect((await Product.findById(product._id)).stock).toBe(10);
  });

  it("takes the items out of stock once, when the order is delivered", async () => {
    const admin = await makeAdmin();
    const product = await makeProduct(admin);
    const order = await makeOrder(admin, product, 3);
    const auth = await bearer(admin);

    await request(app).put(`/api/v1/admin/order/${order._id}`).set("Authorization", auth).send({ orderStatus: "Shipped" });
    const res = await request(app)
      .put(`/api/v1/admin/order/${order._id}`)
      .set("Authorization", auth)
      .send({ orderStatus: "Delivered" });

    expect(res.status).toBe(200);
    expect((await Order.findById(order._id)).orderStatus).toBe("Delivered");
    expect((await Product.findById(product._id)).stock).toBe(7);
  });

  it("refuses to change a delivered order with 400", async () => {
    const admin = await makeAdmin();
    const product = await makeProduct(admin);
    const order = await makeOrder(admin, product);
    const auth = await bearer(admin);
    await request(app).put(`/api/v1/admin/order/${order._id}`).set("Authorization", auth).send({ orderStatus: "Delivered" });

    const res = await request(app)
      .put(`/api/v1/admin/order/${order._id}`)
      .set("Authorization", auth)
      .send({ orderStatus: "Processing" });

    expect(res.status).toBe(400);
    expect((await Product.findById(product._id)).stock).toBe(8);
  });

  it("answers 404 for an id that matches no order", async () => {
    const admin = await makeAdmin();

    const res = await request(app)
      .put(`/api/v1/admin/order/${new mongoose.Types.ObjectId()}`)
      .set("Authorization", await bearer(admin))
      .send({ orderStatus: "Shipped" });

    expect(res.status).toBe(404);
  });
});

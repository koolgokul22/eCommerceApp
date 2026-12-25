jest.mock("cloudinary", () => ({
  v2: { config: jest.fn(), uploader: { upload: jest.fn(), destroy: jest.fn() } },
}));

const request = require("supertest");
const mongoose = require("mongoose");
const app = require("../app");
const Order = require("../models/Order");
const { connect, clear, close, makeUser, makeProduct, bearer } = require("./helpers");

beforeAll(connect);
afterEach(clear);
afterAll(close);

const makeOrder = (user, product) =>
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
      { name: product.name, quantity: 1, image: "https://example.com/p1.jpg", price: product.price, product: product._id },
    ],
    taxAmount: 0,
    shippingAmount: 0,
    totalAmount: product.price,
  });

const makeAdmin = () => makeUser({ name: "Admin", email: "admin@example.com", role: "admin" });

describe("DELETE /api/v1/admin/order/:id", () => {
  it("deletes the order", async () => {
    const admin = await makeAdmin();
    const order = await makeOrder(admin, await makeProduct(admin));

    const res = await request(app)
      .delete(`/api/v1/admin/order/${order._id}`)
      .set("Authorization", await bearer(admin));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(await Order.findById(order._id)).toBeNull();
  });

  it("answers 404 for an id that matches no order", async () => {
    const admin = await makeAdmin();

    const res = await request(app)
      .delete(`/api/v1/admin/order/${new mongoose.Types.ObjectId()}`)
      .set("Authorization", await bearer(admin));

    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/Order not found/);
  });

  it("refuses a user who is not an admin", async () => {
    const user = await makeUser();
    const order = await makeOrder(user, await makeProduct(user));

    const res = await request(app)
      .delete(`/api/v1/admin/order/${order._id}`)
      .set("Authorization", await bearer(user));

    expect(res.status).toBe(403);
    expect(await Order.findById(order._id)).not.toBeNull();
  });
});

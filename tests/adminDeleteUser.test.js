jest.mock("cloudinary", () => ({
  v2: {
    config: jest.fn(),
    uploader: {
      upload: jest.fn(),
      destroy: jest.fn().mockResolvedValue({ result: "ok" }),
    },
  },
}));

const request = require("supertest");
const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;
const app = require("../app");
const User = require("../models/User");
const { connect, clear, close, makeUser, bearer } = require("./helpers");

beforeAll(connect);
afterEach(async () => {
  await clear();
  jest.clearAllMocks();
});
afterAll(close);

const makeAdmin = () =>
  makeUser({ name: "Admin", email: "admin@example.com", role: "admin" });

describe("DELETE /api/v1/admin/user/:id", () => {
  it("deletes the user and their photo", async () => {
    const admin = await makeAdmin();
    const target = await makeUser({
      email: "target@example.com",
      photo: { id: "users/target", secure_url: "https://example.com/t.jpg" },
    });

    const res = await request(app)
      .delete(`/api/v1/admin/user/${target._id}`)
      .set("Authorization", await bearer(admin));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(await User.findById(target._id)).toBeNull();
    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith("users/target");
  });

  it("answers 400 for an id that matches no user", async () => {
    const admin = await makeAdmin();

    const res = await request(app)
      .delete(`/api/v1/admin/user/${new mongoose.Types.ObjectId()}`)
      .set("Authorization", await bearer(admin));

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/does not exist/);
  });

  it("refuses a user who is not an admin", async () => {
    const user = await makeUser();
    const other = await makeUser({ email: "other@example.com" });

    const res = await request(app)
      .delete(`/api/v1/admin/user/${other._id}`)
      .set("Authorization", await bearer(user));

    expect(res.status).toBe(403);
    expect(await User.findById(other._id)).not.toBeNull();
  });
});

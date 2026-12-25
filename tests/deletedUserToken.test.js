jest.mock("cloudinary", () => ({
  v2: { config: jest.fn(), uploader: { upload: jest.fn(), destroy: jest.fn() } },
}));

const request = require("supertest");
const mongoose = require("mongoose");
const app = require("../app");
const User = require("../models/User");
const { updatePassword } = require("../controllers/userController");
const { connect, clear, close, makeUser, bearer } = require("./helpers");

beforeAll(connect);
afterEach(clear);
afterAll(close);

describe("a login token whose account was deleted", () => {
  it("is refused with 401 on the profile route", async () => {
    const user = await makeUser();
    const auth = await bearer(user);
    await User.deleteOne({ _id: user._id });

    const res = await request(app).get("/api/v1/userProfile").set("Authorization", auth);

    expect(res.status).toBe(401);
    expect(res.headers["content-type"]).toMatch(/json/);
    expect(res.body.success).toBe(false);
  });

  it("is refused with 401 on password update", async () => {
    const user = await makeUser();
    const auth = await bearer(user);
    await User.deleteOne({ _id: user._id });

    const res = await request(app)
      .post("/api/v1/password/update")
      .set("Authorization", auth)
      .send({ oldPassword: "password123", newPassword: "newpass456" });

    expect(res.status).toBe(401);
  });
});

describe("POST /api/v1/password/update", () => {
  it("changes the password for a logged-in user", async () => {
    const user = await makeUser();

    const res = await request(app)
      .post("/api/v1/password/update")
      .set("Authorization", await bearer(user))
      .send({ oldPassword: "password123", newPassword: "newpass456" });

    expect(res.status).toBe(200);
    const login = await request(app)
      .post("/api/v1/login")
      .send({ email: "user@example.com", password: "newpass456" });
    expect(login.status).toBe(200);
  });

  it("answers 400 for a wrong old password", async () => {
    const user = await makeUser();

    const res = await request(app)
      .post("/api/v1/password/update")
      .set("Authorization", await bearer(user))
      .send({ oldPassword: "wrong-password", newPassword: "newpass456" });

    expect(res.status).toBe(400);
  });

  it("passes a 404 error on when the user is missing", async () => {
    const next = jest.fn();
    const req = {
      user: { id: new mongoose.Types.ObjectId().toString() },
      body: { oldPassword: "password123", newPassword: "newpass456" },
    };

    await updatePassword(req, {}, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0].code).toBe(404);
  });
});

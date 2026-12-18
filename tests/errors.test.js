const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../app");
const { connect, clear, close, makeUser, bearer } = require("./helpers");

beforeAll(connect);
afterEach(clear);
afterAll(close);

// Every refusal should come back as JSON with the status the code meant,
// not as Express's default 500 HTML page.
const expectJsonError = (res, status, message) => {
  expect(res.status).toBe(status);
  expect(res.headers["content-type"]).toMatch(/json/);
  expect(res.body.success).toBe(false);
  if (message) expect(res.body.message).toMatch(message);
};

describe("login errors", () => {
  it("answers 400 for an unknown email", async () => {
    const res = await request(app)
      .post("/api/v1/login")
      .send({ email: "nobody@example.com", password: "password123" });
    expectJsonError(res, 400, /does not exist/);
  });

  it("answers 400 for a wrong password", async () => {
    await makeUser();
    const res = await request(app)
      .post("/api/v1/login")
      .send({ email: "user@example.com", password: "wrong-password" });
    expectJsonError(res, 400, /Password does not match/);
  });

  it("answers 400 when the email is missing", async () => {
    const res = await request(app).post("/api/v1/login").send({ password: "password123" });
    expectJsonError(res, 400, /Email is required/);
  });
});

describe("login token errors", () => {
  it("answers 401 when there is no token", async () => {
    expectJsonError(await request(app).get("/api/v1/userProfile"), 401, /login/);
  });

  it("answers 401 for a token signed with another secret", async () => {
    const user = await makeUser();
    const forged = jwt.sign({ id: user._id }, "not-the-secret");
    const res = await request(app)
      .get("/api/v1/userProfile")
      .set("Authorization", `Bearer ${forged}`);
    expectJsonError(res, 401);
  });

  it("answers 401 for an expired token", async () => {
    const user = await makeUser();
    const expired = jwt.sign(
      { id: user._id, exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET
    );
    const res = await request(app)
      .get("/api/v1/userProfile")
      .set("Authorization", `Bearer ${expired}`);
    expectJsonError(res, 401);
  });
});

describe("other refusals", () => {
  it("answers 403 when a plain user opens an admin route", async () => {
    const user = await makeUser();
    const res = await request(app)
      .get("/api/v1/admin/users")
      .set("Authorization", await bearer(user));
    expectJsonError(res, 403, /not allowed/);
  });

  it("answers 400 for a product id that is not a valid id", async () => {
    const user = await makeUser();
    const res = await request(app)
      .get("/api/v1/product/not-an-id")
      .set("Authorization", await bearer(user));
    expectJsonError(res, 400);
  });

  it("still answers 200 for a good login", async () => {
    await makeUser();
    const res = await request(app)
      .post("/api/v1/login")
      .send({ email: "user@example.com", password: "password123" });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});

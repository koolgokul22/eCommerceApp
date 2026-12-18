jest.mock("cloudinary", () => ({
  v2: {
    config: jest.fn(),
    uploader: {
      upload: jest.fn().mockResolvedValue({
        public_id: "users/new",
        secure_url: "https://example.com/new.jpg",
      }),
      destroy: jest.fn().mockResolvedValue({ result: "ok" }),
    },
  },
}));

const request = require("supertest");
const app = require("../app");
const User = require("../models/User");
const { connect, clear, close, makeUser, bearer, expectRefused } = require("./helpers");

beforeAll(connect);
afterEach(clear);
afterAll(close);

describe("home", () => {
  it("GET /api/v1/ answers with a greeting", async () => {
    const res = await request(app).get("/api/v1/");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, greeting: "Hello there!" });
  });
});

describe("sign up", () => {
  it("refuses a sign-up without a profile photo and creates no user", async () => {
    const res = await request(app)
      .post("/api/v1/signUp")
      .send({ name: "Asha", email: "asha@example.com", password: "password123" });

    expectRefused(res);
    expect(await User.countDocuments()).toBe(0);
  });

  it("creates the user, stores the photo and a hashed password, and returns a token", async () => {
    const res = await request(app)
      .post("/api/v1/signUp")
      .field("name", "Asha")
      .field("email", "asha@example.com")
      .field("password", "password123")
      .attach("profilePicture", Buffer.from("fake image"), "me.png");

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user.photo.secure_url).toBe("https://example.com/new.jpg");

    const saved = await User.findOne({ email: "asha@example.com" }).select("+password");
    expect(saved.password).not.toBe("password123");
    expect(await saved.comparePassword("password123")).toBe(true);
  });
});

describe("login", () => {
  beforeEach(() => makeUser());

  it("refuses a login without an email", async () => {
    expectRefused(await request(app).post("/api/v1/login").send({ password: "password123" }));
  });

  it("refuses an unknown email", async () => {
    expectRefused(
      await request(app)
        .post("/api/v1/login")
        .send({ email: "nobody@example.com", password: "password123" })
    );
  });

  it("refuses a wrong password", async () => {
    expectRefused(
      await request(app)
        .post("/api/v1/login")
        .send({ email: "user@example.com", password: "wrong-password" })
    );
  });

  it("logs in with the right password, sets an httpOnly cookie and hides the password", async () => {
    const res = await request(app)
      .post("/api/v1/login")
      .send({ email: "user@example.com", password: "password123" });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.email).toBe("user@example.com");
    expect(res.body.user.password).toBeUndefined();

    const cookie = res.headers["set-cookie"].join(";");
    expect(cookie).toMatch(/token=/);
    expect(cookie).toMatch(/HttpOnly/);
  });
});

describe("logged-in routes", () => {
  it("refuses the profile without a token", async () => {
    expectRefused(await request(app).get("/api/v1/userProfile"));
  });

  it("returns the profile for a Bearer token", async () => {
    const user = await makeUser();
    const res = await request(app)
      .get("/api/v1/userProfile")
      .set("Authorization", await bearer(user));

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("user@example.com");
  });

  it("returns the profile for the token cookie", async () => {
    const user = await makeUser();
    const token = await user.getJWTToken();
    const res = await request(app)
      .get("/api/v1/userProfile")
      .set("Cookie", `token=${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("user@example.com");
  });

  it("logout expires the token cookie", async () => {
    const before = Date.now();
    const res = await request(app).get("/api/v1/logout");

    expect(res.status).toBe(200);
    const cookie = res.headers["set-cookie"].find((c) => c.startsWith("token="));
    const expires = Date.parse(/Expires=([^;]+)/.exec(cookie)[1]);
    // Cookie dates have one-second precision.
    expect(expires).toBeLessThanOrEqual(before + 1000);
    expect(cookie).not.toMatch(/token=ey/); // no JWT left in it
  });
});

describe("roles", () => {
  it("keeps the user list for admins only", async () => {
    const user = await makeUser();
    const admin = await makeUser({ email: "admin@example.com", role: "admin" });

    expectRefused(
      await request(app).get("/api/v1/admin/users").set("Authorization", await bearer(user))
    );

    const res = await request(app)
      .get("/api/v1/admin/users")
      .set("Authorization", await bearer(admin));
    expect(res.status).toBe(200);
    expect(res.body.users).toHaveLength(2);
  });

  it("lets a manager list only plain users, by name and email", async () => {
    await makeUser();
    await makeUser({ email: "admin@example.com", role: "admin" });
    const manager = await makeUser({ email: "manager@example.com", role: "manager" });

    const res = await request(app)
      .get("/api/v1/manager/users")
      .set("Authorization", await bearer(manager));

    expect(res.status).toBe(200);
    expect(res.body.users.map((u) => u.email)).toEqual(["user@example.com"]);
  });
});

# E-Commerce REST API

**A Node.js and Express backend for an online clothing store, with JWT auth, role-based access, product search and filtering, orders, and Razorpay and Stripe payments.**

[![CI](https://github.com/koolgokul22/eCommerceApp/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/koolgokul22/eCommerceApp/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![JWT](https://img.shields.io/badge/JWT-000000?logo=jsonwebtokens&logoColor=white)
![Swagger](https://img.shields.io/badge/Swagger-85EA2D?logo=swagger&logoColor=black)

## Features

- **Authentication:** sign up, log in and log out with JWT stored in a cookie; passwords hashed with bcrypt.
- **Password recovery:** forgot-password emails (Nodemailer) with a hashed, expiring reset token.
- **Role-based access:** `user`, `manager` and `admin` roles guard the admin and manager routes.
- **Products:** search, filter by category, price and rating, and paginate through one reusable query builder (`utils/whereClause.js`).
- **Image uploads:** product and profile photos go to Cloudinary.
- **Reviews:** add and remove product reviews, with the average rating kept on the product.
- **Orders:** create orders with shipping, tax and totals; users see their own orders, admins see all.
- **Payments:** Razorpay and Stripe integration.
- **API docs:** Swagger UI at `/api-docs`.

## Architecture

```mermaid
flowchart LR
    C["Client"] --> R["Express routes<br/>/api/v1"]
    R --> M["Middleware<br/>isLoggedIn · isAdmin · isManager"]
    M --> CT["Controllers<br/>user · product · order · payment"]
    CT --> DB[("MongoDB<br/>Mongoose models")]
    CT --> CL["Cloudinary<br/>images"]
    CT --> PAY["Razorpay / Stripe"]
    CT --> MAIL["SMTP<br/>Nodemailer"]
```

## API overview

All routes are under `/api/v1`.

| Area | Endpoints |
|---|---|
| Auth | `POST /signUp`, `POST /login`, `GET /logout`, `POST /forgotpassword`, `POST /password/reset/:token` |
| Profile | `GET /userProfile`, `POST /userProfile/update`, `POST /password/update` |
| Products | `GET /products`, `GET /product/:id`, `PUT /review`, `DELETE /review/:id` |
| Orders | `POST /order/create`, `GET /order/myOrders`, `GET /order/:id` |
| Payments | `GET /razorpayKey`, `POST /payment/razorpay`, `GET /stripeKey`, `POST /payment/stripe` |
| Admin | `POST /admin/product/add`, `GET /admin/products`, `GET /admin/orders`, `GET /admin/users` |
| Manager | `GET /manager/users` |

Full request and response details are in Swagger UI at `http://localhost:<PORT>/api-docs`.

## Getting started

**Prerequisites:** Node.js, a MongoDB database, and accounts for Cloudinary, an SMTP provider, Razorpay and Stripe (test keys are fine).

```bash
git clone https://github.com/koolgokul22/eCommerceApp.git
cd eCommerceApp
npm install
# create a .env file with the variables below
npm run dev        # or: npm start
```

## Tests

```bash
npm test                         # Jest + Supertest
```

The 70 API tests cover sign-up, login, the token cookie and Bearer header, logout, admin and manager role checks, admin user and order delete, viewing and updating orders, login tokens for deleted accounts, product listing with search, paging and price or rating filters, single products, adding, viewing and deleting reviews, admin product add and delete, password reset and password change, and the JSON error responses (400, 401, 403). Cloudinary is mocked, so no image is uploaded. On a laptop the tests start an in-memory MongoDB; GitHub Actions runs them against a MongoDB 6 container on every push and pull request.

## Environment variables

```env
PORT=4000
DB_URL=
JWT_SECRET=
JWT_EXPIRY=
COOKIE_EXPIRY=
FORGOT_PASSWORD_TOKEN_EXPIRY_DURATION=
CLOUDINARY_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
RAZORPAY_API_KEY=
RAZORPAY_API_SECRET=
STRIPE_API_KEY=
STRIPE_API_SECRET=
```

## Project structure

```
config/        database connection
controllers/   request handlers
middlewares/   auth and role checks, async error wrapper
models/        Mongoose schemas: User, Product, Order
routes/        route definitions
utils/         query builder, JWT cookie helper, email sender, custom error
swagger.yaml   API documentation
```

## Roadmap

- Order status updates and delivery tracking for admins
- A `.env.example` file and Docker setup

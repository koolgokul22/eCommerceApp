const BigPromise = require("../middlewares/bigPromise");
const Order = require("../models/Order");
const Product = require("../models/Product");
const CustomError = require("../utils/customError");

//User Controllers
exports.createOrder = BigPromise(async (req, res, next) => {
  const {
    shippingInfo,
    orderItems,
    paymentInfo,
    taxAmount,
    shippingAmount,
    totalAmount,
  } = req.body;

  const orderRes = await Order.create({
    orderItems,
    shippingAmount,
    shippingInfo,
    paymentInfo,
    taxAmount,
    totalAmount,
    user: req.user._id,
  });

  res.status(200).json({
    success: true,
    orderRes,
  });
});

exports.getOrderById = BigPromise(async (req, res, next) => {
  const order = await Order.findById(req.params.id).populate("user", "name email"); // populate(param1, param2) -> param-1 which property of model is to be populated , param-2 space-separated properties to be displayed

  if (!order) {
    return next(new CustomError("Order not found", 404));
  }

  // Only the customer who placed the order, or an admin, may see it
  const isOwner = order.user && order.user._id.toString() === req.user._id.toString();
  if (!isOwner && req.user.role !== "admin") {
    return next(new CustomError("You are not allowed to access this order", 403));
  }

  res.status(200).json({
    success: true,
    order,
  });
});

exports.getUserOrders = BigPromise(async (req, res, next) => {
  const orders = await Order.find({ user: req.user._id });

  res.status(200).json({
    success: true,
    orders,
  });
});

//Admin Controllers
exports.adminGetAllOrders = BigPromise(async (req, res, next) => {
  const orders = await Order.find();

  res.status(200).json({
    success: true,
    orders,
  });
});

exports.adminUpdateOrder = BigPromise(async (req, res, next) => {
  const order = await Order.findById(req.params.id);

  if (!order) {
    return next(new CustomError("Order not found", 404));
  }

  if (order.orderStatus === "Delivered") {
    return next(new CustomError("Order is already marked as delivered", 400));
  }

  order.orderStatus = req.body.orderStatus;

  // Take the items out of stock once, when the order is delivered. A delivered
  // order can't be updated again, so this can't run twice for the same order.
  if (order.orderStatus === "Delivered") {
    for (const item of order.orderItems) {
      await _updateProductStock(item.product, item.quantity);
    }
  }

  await order.save();

  res.status(200).json({
    success: true,
  });
});

exports.adminDeleteOrder = BigPromise(async (req, res, next) => {
  const order = await Order.findById(req.params.id);

  if (!order) {
    return next(new CustomError("Order not found", 404));
  }

  await order.remove();

  res.status(200).json({
    success: true,
  });
});

async function _updateProductStock(productId, quantity) {
  const product = await Product.findById(productId);

  if (!product) {
    throw new CustomError(`Product ${productId} not found`, 404);
  }

  product.stock = product.stock - quantity;

  await product.save({ validateBeforeSave: false });
}

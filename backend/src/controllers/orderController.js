import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import sendEmail from '../utils/sendEmail.js';
import { buildOrderConfirmationEmail } from '../utils/orderConfirmationEmail.js';

export const dispatchOrderConfirmationEmail = async (
  order,
  user,
  emailSender = sendEmail
) => {
  if (!user?.email) {
    return false;
  }

  const { subject, text, html, shopName } = buildOrderConfirmationEmail({
    order,
    user,
  });

  await emailSender({
    email: user.email,
    subject,
    text,
    html,
    fromName: shopName,
  });

  return true;
};

export const createOrder = async (req, res) => {
  try {
    const {
      orderItems,
      shippingAddress,
      paymentMethod,
      paymentResult,
      taxPrice,
      shippingPrice,
      totalPrice,
      discountAmount,
      couponCode,
    } = req.body;

    if (!Array.isArray(orderItems) || orderItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Order must contain at least one item',
      });
    }

    const allowedPaymentMethods = [
      'credit_card',
      'paypal',
      'stripe',
      'cash_on_delivery',
    ];
    if (!allowedPaymentMethods.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: 'Please select a valid payment method',
      });
    }

    const requiredAddressFields = [
      ['fullName', 'Full name'],
      ['street', 'Street address'],
      ['city', 'City'],
      ['state', 'State'],
      ['zipCode', 'ZIP code'],
      ['country', 'Country'],
      ['phone', 'Phone number'],
    ];

    const normalizedAddress = {};
    for (const [key, label] of requiredAddressFields) {
      const value = String(shippingAddress?.[key] ?? '').trim();
      if (!value) {
        return res.status(400).json({
          success: false,
          message: `${label} is required in shipping address`,
        });
      }
      normalizedAddress[key] = value;
    }

    // Pass 1: Verify all products and stock availability before mutating stock
    const stockAdjustments = [];
    const normalizedItems = [];

    for (const item of orderItems) {
      const productId = item?.product?._id || item?.product;
      if (!productId) {
        return res.status(400).json({
          success: false,
          message: 'Each order item must reference a valid product',
        });
      }

      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        return res.status(400).json({
          success: false,
          message: `Invalid quantity for ${item.name || 'item'}`,
        });
      }

      const product = await Product.findById(productId);
      if (!product) {
        return res.status(404).json({
          success: false,
          message: `Product ${item.name || ''} not found`.trim(),
        });
      }

      const allSizes = Array.isArray(product.sizes) ? product.sizes : [];
      const hasConfiguredSizes = allSizes.some(
        (s) => s && typeof s.size === 'string' && s.size.trim() !== ''
      );

      let resolvedSize = item.size;

      if (hasConfiguredSizes) {
        const requestedSize = String(item.size || '').trim().toLowerCase();
        const sizeIndex = allSizes.findIndex(
          (s) =>
            s &&
            typeof s.size === 'string' &&
            s.size.trim().toLowerCase() === requestedSize
        );

        const sizeStock = sizeIndex !== -1 ? allSizes[sizeIndex] : null;
        if (!sizeStock) {
          return res.status(400).json({
            success: false,
            message: `Selected size "${item.size || 'N/A'}" is not available for ${item.name || product.name}`,
          });
        }

        const rawStock = sizeStock.stock;
        const currentStock =
          rawStock === null || rawStock === undefined || rawStock === ''
            ? 0
            : Number(rawStock);

        if (!Number.isFinite(currentStock) || currentStock < quantity) {
          return res.status(400).json({
            success: false,
            message: `Insufficient stock for ${item.name || product.name} in size ${sizeStock.size}`,
          });
        }

        resolvedSize = sizeStock.size;
        stockAdjustments.push({
          product,
          sizeIndex,
          nextStock: currentStock - quantity,
        });
      }

      const unitPrice = Number(
        item.price ?? product.discountPrice ?? product.price ?? 0
      );

      normalizedItems.push({
        product: product._id,
        name: item.name || product.name,
        price: Number.isFinite(unitPrice) ? unitPrice : Number(product.price || 0),
        quantity,
        size: resolvedSize || 'One Size',
        color: item.color || 'Default',
        image: item.image || product.images?.[0]?.url,
      });
    }

    // Pass 2: Deduct stock once all items are validated
    for (const { product, sizeIndex, nextStock } of stockAdjustments) {
      product.sizes[sizeIndex].stock = nextStock;
      await product.save({ validateBeforeSave: false });
    }

    const paidOnline =
      Boolean(paymentMethod) && paymentMethod !== 'cash_on_delivery';
    const isPaid =
      typeof req.body.isPaid === 'boolean' ? req.body.isPaid : paidOnline;

    const order = await Order.create({
      user: req.user._id || req.user.id,
      orderItems: normalizedItems,
      shippingAddress: normalizedAddress,
      paymentMethod,
      paymentResult,
      taxPrice: Number(taxPrice) || 0,
      shippingPrice: Number(shippingPrice) || 0,
      totalPrice: Number(totalPrice) || 0,
      discountAmount: Number(discountAmount) || 0,
      couponCode,
      isPaid,
      paidAt: isPaid ? new Date() : undefined,
    });

    // Send confirmation email to the authenticated user's account email
    let emailSent = false;
    try {
      const orderOwner = req.user?.email
        ? req.user
        : await User.findById(req.user.id).select('name email');
      emailSent = await dispatchOrderConfirmationEmail(order, orderOwner);
    } catch (emailError) {
      console.error(
        'Order confirmation email failed:',
        emailError?.message || emailError
      );
    }

    res.status(201).json({
      success: true,
      data: order,
      emailSent,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const getOrders = async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user.id })
      .populate('orderItems.product', 'name images')
      .sort('-createdAt');
    res.json({
      success: true,
      data: orders,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const getOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('user', 'name email')
      .populate('orderItems.product', 'name images');

    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: 'Order not found' });
    }

    // Check if user owns the order or is admin/superadmin
    if (
      order.user._id.toString() !== req.user.id &&
      req.user.role !== 'admin' &&
      req.user.role !== 'superadmin'
    ) {
      return res
        .status(403)
        .json({ success: false, message: 'Not authorized' });
    }

    res.json({
      success: true,
      data: order,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: 'Order not found' });
    }

    order.orderStatus = status;
    if (status === 'delivered') {
      order.isDelivered = true;
      order.deliveredAt = Date.now();
    }
    if (status === 'cancelled') {
      // Restore stock
      for (const item of order.orderItems) {
        const product = await Product.findById(item.product);
        if (product) {
          const sizeIndex = product.sizes.findIndex(
            (s) => s.size === item.size
          );
          if (sizeIndex !== -1) {
            product.sizes[sizeIndex].stock += item.quantity;
            await product.save();
          }
        }
      }
    }

    await order.save();
    res.json({
      success: true,
      data: order,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// Admin: Get all orders
export const getAllOrders = async (req, res) => {
  try {
    const orders = await Order.find()
      .populate('user', 'name email')
      .populate('orderItems.product', 'name')
      .sort('-createdAt');
    res.json({
      success: true,
      data: orders,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// Admin: Delete order
export const deleteOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    await Order.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'Order deleted successfully',
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
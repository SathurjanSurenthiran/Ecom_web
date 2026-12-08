import test from 'node:test';
import assert from 'node:assert/strict';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import {
  createOrder,
  dispatchOrderConfirmationEmail,
} from './orderController.js';

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

const baseAddress = {
  fullName: 'Alice',
  street: '10 Main St',
  city: 'Colombo',
  state: 'WP',
  zipCode: '00100',
  country: 'Sri Lanka',
  phone: '0770000000',
};

test('dispatchOrderConfirmationEmail sends email to authenticated user account', async () => {
  let capturedEmail = null;
  const sent = await dispatchOrderConfirmationEmail(
    {
      _id: '665f1a2b3c4d5e6f7a8b9c0d',
      orderItems: [{ name: 'Essential Tee', price: 40, quantity: 2, size: 'M' }],
      shippingAddress: baseAddress,
      paymentMethod: 'credit_card',
      isPaid: true,
      taxPrice: 6.4,
      shippingPrice: 10,
      totalPrice: 96.4,
    },
    { name: 'Alice', email: 'alice.login@example.com' },
    async (payload) => {
      capturedEmail = payload;
    }
  );

  assert.equal(sent, true);
  assert.equal(capturedEmail.email, 'alice.login@example.com');
  assert.match(capturedEmail.subject, /\$96\.40/);
  assert.match(capturedEmail.html, /Essential Tee/);
  assert.match(capturedEmail.html, /\$96\.40/);
});

test('createOrder validates stock before deducting, uses validateBeforeSave:false, and creates paid online order', async () => {
  const originalFindProduct = Product.findById;
  const originalCreateOrder = Order.create;
  const originalFindUser = User.findById;

  let saveOptions = null;
  const productDoc = {
    _id: 'prod-1',
    name: 'Linen Shirt',
    price: 80,
    images: [{ url: 'https://example.com/shirt.jpg' }],
    sizes: [{ size: 'M', stock: 5 }],
    savedCount: 0,
    async save(options) {
      saveOptions = options;
      this.savedCount += 1;
      return this;
    },
  };

  Product.findById = async () => productDoc;
  User.findById = () => ({
    select: async () => null,
  });
  Order.create = async (doc) => ({
    _id: '665f1a2b3c4d5e6f7a8b9c99',
    createdAt: new Date(),
    ...doc,
  });

  try {
    const req = {
      user: { id: 'user-1', name: 'Bob', email: '' },
      body: {
        orderItems: [
          { product: 'prod-1', name: 'Linen Shirt', price: 80, quantity: 2, size: 'm' },
        ],
        shippingAddress: baseAddress,
        paymentMethod: 'credit_card',
        taxPrice: 12.8,
        shippingPrice: 0,
        totalPrice: 172.8,
      },
    };
    const res = createMockRes();

    await createOrder(req, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.isPaid, true);
    assert.equal(res.body.data.orderItems[0].size, 'M');
    assert.equal(productDoc.sizes[0].stock, 3);
    assert.equal(productDoc.savedCount, 1);
    assert.deepEqual(saveOptions, { validateBeforeSave: false });
  } finally {
    Product.findById = originalFindProduct;
    Order.create = originalCreateOrder;
    User.findById = originalFindUser;
  }
});

test('createOrder supports products with no configured sizes and cash_on_delivery', async () => {
  const originalFindProduct = Product.findById;
  const originalCreateOrder = Order.create;
  const originalFindUser = User.findById;

  const productDoc = {
    _id: 'prod-2',
    name: 'Leather Belt',
    price: 45,
    images: [],
    sizes: [{ size: '', stock: null }],
  };

  Product.findById = async () => productDoc;
  User.findById = () => ({
    select: async () => null,
  });
  Order.create = async (doc) => ({
    _id: '665f1a2b3c4d5e6f7a8b9c77',
    createdAt: new Date(),
    ...doc,
  });

  try {
    const req = {
      user: { id: 'user-2', name: 'Cara', email: '' },
      body: {
        orderItems: [
          { product: 'prod-2', name: 'Leather Belt', price: 45, quantity: 1, size: 'One Size' },
        ],
        shippingAddress: baseAddress,
        paymentMethod: 'cash_on_delivery',
        taxPrice: 3.6,
        shippingPrice: 10,
        totalPrice: 58.6,
      },
    };
    const res = createMockRes();

    await createOrder(req, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.data.isPaid, false);
    assert.equal(res.body.data.orderItems[0].size, 'One Size');
  } finally {
    Product.findById = originalFindProduct;
    Order.create = originalCreateOrder;
    User.findById = originalFindUser;
  }
});

test('createOrder returns 400 cleanly when configured size stock is null or insufficient', async () => {
  const originalFindProduct = Product.findById;

  Product.findById = async () => ({
    _id: 'prod-3',
    name: 'Denim Jacket',
    price: 120,
    sizes: [{ size: 'L', stock: null }],
  });

  try {
    const req = {
      user: { id: 'user-3', name: 'Dan', email: 'dan@example.com' },
      body: {
        orderItems: [
          { product: 'prod-3', name: 'Denim Jacket', price: 120, quantity: 1, size: 'L' },
        ],
        shippingAddress: baseAddress,
        paymentMethod: 'paypal',
        taxPrice: 9.6,
        shippingPrice: 0,
        totalPrice: 129.6,
      },
    };
    const res = createMockRes();

    await createOrder(req, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /Insufficient stock/);
  } finally {
    Product.findById = originalFindProduct;
  }
});

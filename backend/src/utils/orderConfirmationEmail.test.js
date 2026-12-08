import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderConfirmationEmail,
  formatCurrency,
  formatPaymentMethodLabel,
} from './orderConfirmationEmail.js';

test('formatCurrency formats numbers to USD two decimals', () => {
  assert.equal(formatCurrency(120), '$120.00');
  assert.equal(formatCurrency(49.5), '$49.50');
});

test('formatPaymentMethodLabel converts payment enum values', () => {
  assert.equal(formatPaymentMethodLabel('credit_card'), 'Credit Card');
  assert.equal(formatPaymentMethodLabel('paypal'), 'PayPal');
  assert.equal(
    formatPaymentMethodLabel('cash_on_delivery'),
    'Cash on Delivery'
  );
});

test('buildOrderConfirmationEmail includes shop name, order items, amounts, shipping address, and payment status', () => {
  const result = buildOrderConfirmationEmail({
    shopName: 'FitFlex',
    frontendUrl: 'http://localhost:5173',
    user: {
      name: 'Sathurjan',
      email: 'sathu@example.com',
    },
    order: {
      _id: '665f1a2b3c4d5e6f7a8b9c0d',
      createdAt: '2026-12-07T14:00:00.000Z',
      orderStatus: 'pending',
      paymentMethod: 'credit_card',
      isPaid: true,
      orderItems: [
        {
          name: 'Tailored Wool Blazer',
          price: 150,
          quantity: 2,
          size: 'L',
          color: 'Black',
          image: 'https://res.cloudinary.com/demo/image/upload/blazer.jpg',
        },
      ],
      shippingAddress: {
        fullName: 'Sathurjan',
        street: '245 Galle Road',
        city: 'Colombo',
        state: 'Western',
        zipCode: '00300',
        country: 'Sri Lanka',
        phone: '+94771234567',
      },
      discountAmount: 20,
      couponCode: 'WELCOME20',
      shippingPrice: 0,
      taxPrice: 24,
      totalPrice: 304,
    },
  });

  assert.match(result.subject, /FitFlex/);
  assert.match(result.subject, /7A8B9C0D/);
  assert.match(result.subject, /\$304\.00/);

  assert.match(result.text, /Tailored Wool Blazer/);
  assert.match(result.text, /\$300\.00/);
  assert.match(result.text, /WELCOME20/);
  assert.match(result.text, /Total Amount: \$304\.00/);
  assert.match(result.text, /245 Galle Road/);

  assert.match(result.html, /FitFlex/);
  assert.match(result.html, /Tailored Wool Blazer/);
  assert.match(result.html, /Credit Card/);
  assert.match(result.html, /Paid/);
  assert.match(result.html, /\$304\.00/);
  assert.match(result.html, /FREE/);
  assert.match(result.html, /http:\/\/localhost:5173\/orders/);
});

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sanitizeImageUrl = (url) => {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
};

export const formatCurrency = (amount) => {
  const num = Number(amount);
  const safeAmount = Number.isFinite(num) ? num : 0;
  return `$${safeAmount.toFixed(2)}`;
};

export const formatPaymentMethodLabel = (method) => {
  const labels = {
    credit_card: 'Credit Card',
    paypal: 'PayPal',
    stripe: 'Stripe',
    cash_on_delivery: 'Cash on Delivery',
  };
  return labels[method] || String(method || 'Not specified').replace(/_/g, ' ');
};

export const formatOrderDate = (dateInput) => {
  const date = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

/**
 * Builds subject, plain-text, and HTML content for a customer order confirmation email.
 */
export const buildOrderConfirmationEmail = ({
  order,
  user,
  shopName = process.env.SHOP_NAME || 'FitFlex',
  frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173',
}) => {
  const safeShopName = (shopName || 'FitFlex').trim() || 'FitFlex';
  const orderId = String(order?._id || '');
  const shortOrderId = orderId ? orderId.slice(-8).toUpperCase() : 'NEW';
  const customerName =
    user?.name || order?.shippingAddress?.fullName || 'Valued Customer';
  const orderDate = formatOrderDate(order?.createdAt);
  const paymentMethodLabel = formatPaymentMethodLabel(order?.paymentMethod);
  const paymentStatusLabel = order?.isPaid
    ? 'Paid'
    : order?.paymentMethod === 'cash_on_delivery'
      ? 'Pay on Delivery'
      : 'Payment Pending';

  const items = Array.isArray(order?.orderItems) ? order.orderItems : [];
  const itemsSubtotal = items.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
    0
  );
  const discountAmount = Number(order?.discountAmount || 0);
  const shippingPrice = Number(order?.shippingPrice || 0);
  const taxPrice = Number(order?.taxPrice || 0);
  const totalPrice = Number(
    order?.totalPrice ??
      Math.max(0, itemsSubtotal - discountAmount) + shippingPrice + taxPrice
  );

  const address = order?.shippingAddress || {};
  const ordersUrl = `${String(frontendUrl).replace(/\/+$/, '')}/orders`;

  const subject = `${safeShopName} - Order Confirmed (#${shortOrderId}) | Total ${formatCurrency(totalPrice)}`;

  const textItems = items
    .map((item, idx) => {
      const variantParts = [
        item.size ? `Size: ${item.size}` : null,
        item.color && item.color !== 'Default' ? `Color: ${item.color}` : null,
      ]
        .filter(Boolean)
        .join(', ');
      const lineTotal = Number(item.price || 0) * Number(item.quantity || 0);
      return `${idx + 1}. ${item.name}${variantParts ? ` (${variantParts})` : ''} x${item.quantity} - ${formatCurrency(lineTotal)}`;
    })
    .join('\n');

  const text = [
    `Hello ${customerName},`,
    '',
    `Thank you for shopping with ${safeShopName}! Your order has been confirmed.`,
    '',
    `Order ID: #${orderId}`,
    `Order Reference: #${shortOrderId}`,
    orderDate ? `Order Date: ${orderDate}` : null,
    `Order Status: ${String(order?.orderStatus || 'pending').toUpperCase()}`,
    `Payment Method: ${paymentMethodLabel}`,
    `Payment Status: ${paymentStatusLabel}`,
    '',
    'Order Items:',
    textItems || 'No items',
    '',
    `Subtotal: ${formatCurrency(itemsSubtotal)}`,
    discountAmount > 0
      ? `Discount${order?.couponCode ? ` (${order.couponCode})` : ''}: -${formatCurrency(discountAmount)}`
      : null,
    `Shipping: ${shippingPrice === 0 ? 'FREE' : formatCurrency(shippingPrice)}`,
    `Tax: ${formatCurrency(taxPrice)}`,
    `Total Amount: ${formatCurrency(totalPrice)}`,
    '',
    'Shipping Address:',
    address.fullName || customerName,
    address.street || '',
    [address.city, address.state, address.zipCode].filter(Boolean).join(', '),
    address.country || '',
    address.phone ? `Phone: ${address.phone}` : '',
    '',
    `View your order details: ${ordersUrl}`,
    '',
    `Thank you for choosing ${safeShopName}.`,
  ]
    .filter((line) => line !== null && line !== '')
    .join('\n');

  const htmlItems = items
    .map((item) => {
      const safeName = escapeHtml(item.name || 'Product');
      const qty = Number(item.quantity || 0);
      const unitPrice = Number(item.price || 0);
      const lineTotal = unitPrice * qty;
      const variantText = [
        item.size ? `Size: ${escapeHtml(item.size)}` : null,
        item.color && item.color !== 'Default'
          ? `Color: ${escapeHtml(item.color)}`
          : null,
      ]
        .filter(Boolean)
        .join(' &middot; ');
      const imageUrl = sanitizeImageUrl(item.image);

      return `
        <tr>
          <td style="padding: 14px 0; border-bottom: 1px solid #ececf0; vertical-align: top;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              <tr>
                ${
                  imageUrl
                    ? `<td width="60" style="padding-right: 12px; vertical-align: top;">
                        <img src="${escapeHtml(imageUrl)}" alt="${safeName}" width="52" height="62" style="display: block; object-fit: cover; border-radius: 8px; border: 1px solid #e4e4e7;" />
                      </td>`
                    : ''
                }
                <td style="vertical-align: top;">
                  <div style="font-size: 14px; font-weight: 600; color: #09090b; line-height: 1.4;">${safeName}</div>
                  ${
                    variantText
                      ? `<div style="font-size: 12px; color: #71717a; margin-top: 3px;">${variantText}</div>`
                      : ''
                  }
                  <div style="font-size: 12px; color: #52525b; margin-top: 4px;">Qty: ${qty} &times; ${formatCurrency(unitPrice)}</div>
                </td>
                <td align="right" style="vertical-align: top; white-space: nowrap; font-size: 14px; font-weight: 700; color: #09090b; padding-left: 12px;">
                  ${formatCurrency(lineTotal)}
                </td>
              </tr>
            </table>
          </td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div style="margin: 0; padding: 32px 16px; background-color: #f4f4f6; font-family: 'Inter', Arial, sans-serif; color: #18181b;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 620px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
        <!-- Brand Header -->
        <tr>
          <td style="background-color: #09090b; padding: 28px 32px; text-align: center;">
            <div style="font-size: 26px; font-weight: 700; letter-spacing: 0.04em; color: #ffffff;">${escapeHtml(safeShopName)}</div>
            <div style="margin-top: 6px; font-size: 11px; letter-spacing: 0.2em; text-transform: uppercase; color: #a1a1aa;">Order Confirmation</div>
          </td>
        </tr>

        <!-- Hero Status -->
        <tr>
          <td style="padding: 32px 32px 20px;">
            <div style="display: inline-block; padding: 5px 12px; border-radius: 999px; background-color: #ecfdf5; color: #047857; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;">
              Order Placed Successfully
            </div>
            <h1 style="margin: 14px 0 8px; font-size: 22px; font-weight: 700; color: #09090b;">
              Thank you for your order, ${escapeHtml(customerName)}!
            </h1>
            <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #52525b;">
              We have received your order and are preparing it for dispatch. Below is your complete receipt and order summary.
            </p>
          </td>
        </tr>

        <!-- Order Meta Grid -->
        <tr>
          <td style="padding: 0 32px 24px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 12px; padding: 16px;">
              <tr>
                <td width="50%" style="padding: 6px 8px; vertical-align: top;">
                  <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #71717a;">Order Reference</div>
                  <div style="font-size: 14px; font-weight: 700; color: #09090b; margin-top: 3px;">#${escapeHtml(shortOrderId)}</div>
                  <div style="font-size: 11px; color: #71717a; margin-top: 2px; word-break: break-all;">ID: ${escapeHtml(orderId)}</div>
                </td>
                <td width="50%" style="padding: 6px 8px; vertical-align: top;">
                  <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #71717a;">Order Date</div>
                  <div style="font-size: 13px; font-weight: 600; color: #09090b; margin-top: 3px;">${escapeHtml(orderDate || 'Just now')}</div>
                </td>
              </tr>
              <tr>
                <td width="50%" style="padding: 10px 8px 4px; vertical-align: top;">
                  <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #71717a;">Payment Method</div>
                  <div style="font-size: 13px; font-weight: 600; color: #09090b; margin-top: 3px;">${escapeHtml(paymentMethodLabel)}</div>
                </td>
                <td width="50%" style="padding: 10px 8px 4px; vertical-align: top;">
                  <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #71717a;">Payment Status</div>
                  <div style="font-size: 13px; font-weight: 600; color: ${order?.isPaid ? '#047857' : '#b45309'}; margin-top: 3px;">${escapeHtml(paymentStatusLabel)}</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Ordered Items -->
        <tr>
          <td style="padding: 0 32px 24px;">
            <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #71717a; margin-bottom: 8px;">
              Order Details
            </div>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              ${htmlItems}
            </table>
          </td>
        </tr>

        <!-- Totals Breakdown -->
        <tr>
          <td style="padding: 0 32px 28px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 12px; padding: 16px;">
              <tr>
                <td style="padding: 4px 0; font-size: 13px; color: #52525b;">Subtotal</td>
                <td align="right" style="padding: 4px 0; font-size: 13px; font-weight: 600; color: #09090b;">${formatCurrency(itemsSubtotal)}</td>
              </tr>
              ${
                discountAmount > 0
                  ? `<tr>
                      <td style="padding: 4px 0; font-size: 13px; color: #047857;">Discount${order?.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}</td>
                      <td align="right" style="padding: 4px 0; font-size: 13px; font-weight: 600; color: #047857;">-${formatCurrency(discountAmount)}</td>
                    </tr>`
                  : ''
              }
              <tr>
                <td style="padding: 4px 0; font-size: 13px; color: #52525b;">Shipping</td>
                <td align="right" style="padding: 4px 0; font-size: 13px; font-weight: 600; color: #09090b;">${shippingPrice === 0 ? 'FREE' : formatCurrency(shippingPrice)}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0 10px; font-size: 13px; color: #52525b;">Tax</td>
                <td align="right" style="padding: 4px 0 10px; font-size: 13px; font-weight: 600; color: #09090b;">${formatCurrency(taxPrice)}</td>
              </tr>
              <tr>
                <td style="padding: 12px 0 0; border-top: 1px solid #d4d4d8; font-size: 15px; font-weight: 700; color: #09090b;">Total Amount</td>
                <td align="right" style="padding: 12px 0 0; border-top: 1px solid #d4d4d8; font-size: 18px; font-weight: 800; color: #09090b;">${formatCurrency(totalPrice)}</td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Shipping Address -->
        <tr>
          <td style="padding: 0 32px 28px;">
            <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #71717a; margin-bottom: 8px;">
              Shipping Address
            </div>
            <div style="border: 1px solid #e4e4e7; border-radius: 12px; padding: 14px 16px; font-size: 13px; line-height: 1.6; color: #3f3f46;">
              <strong style="color: #09090b;">${escapeHtml(address.fullName || customerName)}</strong><br />
              ${escapeHtml(address.street || '')}<br />
              ${escapeHtml([address.city, address.state, address.zipCode].filter(Boolean).join(', '))}<br />
              ${escapeHtml(address.country || '')}
              ${address.phone ? `<br />Phone: ${escapeHtml(address.phone)}` : ''}
            </div>
          </td>
        </tr>

        <!-- CTA -->
        <tr>
          <td style="padding: 0 32px 32px; text-align: center;">
            <a href="${escapeHtml(ordersUrl)}" target="_blank" style="display: inline-block; background-color: #09090b; color: #ffffff; text-decoration: none; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; padding: 14px 28px; border-radius: 10px;">
              View My Orders
            </a>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background-color: #fafafa; border-top: 1px solid #e4e4e7; padding: 20px 32px; text-align: center;">
            <p style="margin: 0; font-size: 12px; color: #71717a;">
              Sent by <strong style="color: #09090b;">${escapeHtml(safeShopName)}</strong> &middot; Automated Order Confirmation
            </p>
          </td>
        </tr>
      </table>
    </div>
  `;

  return { subject, text, html, shopName: safeShopName };
};

import nodemailer from 'nodemailer';

const sendViaBrevoApi = async ({
  apiKey,
  senderEmail,
  shopName,
  toEmail,
  subject,
  text,
  html,
}) => {
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: {
        name: shopName,
        email: senderEmail,
      },
      to: [{ email: toEmail }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `Brevo email API failed (${response.status}): ${errorBody || response.statusText}`
    );
  }
};

const sendEmail = async (options) => {
  const {
    BREVO_API_KEY,
    EMAIL_HOST,
    EMAIL_PORT,
    EMAIL_USER,
    EMAIL_PASS,
    EMAIL_FROM,
  } = process.env;

  const shopName = options.fromName || process.env.SHOP_NAME || 'FitFlex';
  const senderEmail = EMAIL_FROM || EMAIL_USER;

  if (BREVO_API_KEY) {
    if (!senderEmail) {
      throw new Error(
        'Brevo sender email is missing. Set EMAIL_FROM in backend/.env to your verified Brevo sender email.'
      );
    }

    await sendViaBrevoApi({
      apiKey: BREVO_API_KEY,
      senderEmail,
      shopName,
      toEmail: options.email,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    return;
  }

  if (!EMAIL_HOST || !EMAIL_USER || !EMAIL_PASS) {
    throw new Error(
      'Email service is not configured. Set BREVO_API_KEY + EMAIL_FROM, or EMAIL_HOST, EMAIL_USER, EMAIL_PASS, and EMAIL_FROM in backend/.env.'
    );
  }

  const port = Number(EMAIL_PORT) || 587;

  const transporter = nodemailer.createTransport({
    host: EMAIL_HOST,
    port,
    secure: port === 465,
    auth: {
      user: EMAIL_USER,
      pass: EMAIL_PASS,
    },
  });

  const mailOptions = {
    from: `"${shopName}" <${senderEmail}>`,
    to: options.email,
    subject: options.subject,
    text: options.text,
    html: options.html,
  };

  await transporter.sendMail(mailOptions);
};

export default sendEmail;

const mongoose = require('mongoose');

const PaymentSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  studentName: {
    type: String,
    required: true,
  },
  email: {
    type: String,
    required: true,
  },
  phone: {
    type: String,
  },
  // Billing details typed on the site checkout form. Stripe's hosted page has no
  // way to prefill a guest checkout, so the order keeps its own copy — this is
  // what the invoice, the receipt and admissions use.
  billingAddress: {
    firstName: { type: String, default: '' },
    lastName: { type: String, default: '' },
    company: { type: String, default: '' },
    street: { type: String, default: '' },
    apartment: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    zip: { type: String, default: '' },
    country: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
  },
  // The address Stripe's own page collects for the card, copied from the
  // signature-verified webhook. It can differ from the form above (the
  // cardholder may pay with a different billing address).
  cardholderAddress: {
    name: { type: String, default: '' },
    line1: { type: String, default: '' },
    line2: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    postalCode: { type: String, default: '' },
    country: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true,
  },
  courseTitle: {
    type: String,
    required: true,
  },
  batch: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Batch',
  },
  lead: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Lead',
  },
  tier: {
    type: String,
    enum: ['deposit', 'full', 'personalized', 'installment'],
    default: 'deposit',
  },
  amount: {
    type: Number,
    required: true,
  },
  originalPrice: {
    type: Number,
  },
  discountAmount: {
    type: Number,
    default: 0,
  },
  couponCode: {
    type: String,
    default: '',
  },
  currency: {
    type: String,
    default: 'USD',
  },
  status: {
    type: String,
    // Payments are created as Pending and may only become Paid once Stripe
    // confirms the charge through a signature-verified webhook.
    enum: ['Paid', 'Pending', 'Failed', 'Expired', 'Refunded'],
    default: 'Pending',
  },
  transactionId: {
    type: String,
    required: true,
    unique: true,
  },
  invoiceNumber: {
    type: String,
    required: true,
    unique: true,
  },
  paymentMethod: {
    type: String,
    default: 'Card / Stripe Secure Checkout',
  },
  paymentDate: {
    type: Date,
    default: Date.now,
  },
  // ── Gateway / settlement tracking (kept for audit + idempotency) ──
  provider: {
    type: String,
    default: 'stripe',
  },
  checkoutSessionId: {
    type: String,
    default: '',
    index: true,
  },
  checkoutSessionUrl: {
    type: String,
    default: '',
  },
  stripePaymentIntentId: {
    type: String,
    default: '',
  },
  couponLabel: {
    type: String,
    default: '',
  },
  paidAt: {
    type: Date,
  },
  failureReason: {
    type: String,
    default: '',
  },
  // ── Refunds (currently the admin's live smoke test) ──
  // Kept on the payment itself so the money-out step is as auditable as the
  // money-in step, and so a retry can never refund the same charge twice.
  refundId: {
    type: String,
    default: '',
  },
  refundAmount: {
    type: Number,
  },
  refundedAt: {
    type: Date,
  },
  // A smoke test is a real, tiny charge an admin takes to prove the whole
  // pipeline, refunded immediately. It is never a sale: no student, enrollment
  // or email is created, and the ledger/revenue totals skip it.
  smokeTest: {
    type: Boolean,
    default: false,
    index: true,
  },
  // Set when the watchdog had to tell the owner that no signed webhook arrived.
  // Repeat emails would train everyone to ignore them, so it is sent once.
  watchdogNotifiedAt: {
    type: Date,
  },
  // Stripe event ids already processed — guarantees a retried webhook can never
  // enroll the same student twice.
  webhookEventIds: {
    type: [String],
    default: [],
  },
}, {
  timestamps: true,
});

PaymentSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Payment', PaymentSchema);

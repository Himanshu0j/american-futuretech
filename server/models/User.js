const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'User name is required'],
    trim: true,
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email'],
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: 6,
    select: false,
  },
  phone: {
    type: String,
    trim: true,
    default: '',
  },
  role: {
    type: String,
    enum: ['SUPERADMIN', 'ADMIN', 'COUNSELOR', 'INSTRUCTOR', 'STUDENT', 'SuperAdmin', 'Admin', 'Counselor', 'Instructor'],
    default: 'STUDENT',
  },
  permissions: {
    type: [String],
    default: [],
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  // Brute-force protection: failed attempts are counted per account and a
  // temporary lock is applied once the limit is crossed.
  failedLoginAttempts: {
    type: Number,
    default: 0,
  },
  lockUntil: {
    type: Date,
    default: null,
  },
  // Failed-login counters scoped to (account + network). A lock now applies to
  // the IP that caused it, so a stranger can no longer lock a real admin out
  // of their own account by sending five wrong passwords from one machine.
  loginThrottle: [{
    key: { type: String, default: '' },
    attempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
  }],
  // Bumped on staff sign-out so a copied staff token stops working at once.
  tokenVersion: {
    type: Number,
    default: 0,
  },
  // Timestamp of the last password change; tokens issued before it are refused
  // so rotating a password also revokes every existing session.
  passwordChangedAt: {
    type: Date,
    default: null,
  },
  // Student access history. Written by utils/studentActivity.js on login,
  // heartbeat and sign-out so the admin roster can show a real last-seen time
  // instead of inferring it from the browser.
  lastLoginAt: {
    type: Date,
    default: null,
  },
  lastLogoutAt: {
    type: Date,
    default: null,
  },
  lastSeenAt: {
    type: Date,
    default: null,
  },
  lastLoginIp: {
    type: String,
    default: '',
  },
  avatar: {
    type: String,
    // Served from this site: the CSP is `img-src 'self' data:`, so a default
    // pointing at Unsplash would give every new student a broken avatar.
    default: '/images/avatars/default-avatar.webp',
  },
  bio: {
    type: String,
    default: '',
  },
  // Student-specific profile fields.
  // NOTE: mongoose strict mode drops anything not declared here, so the admin
  // "Add Student" assignments (personalized track + LMS module access) MUST stay
  // declared or the panel would report success while storing nothing.
  studentDetails: {
    enrollmentNumber: { type: String, default: '' },
    assignedBatch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch' },
    targetCareer: { type: String, default: '' },
    linkedLead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead' },
    personalizedLearning: { type: Boolean, default: false },
    lmsAccess: {
      classroom: { type: Boolean, default: true },
      recordings: { type: Boolean, default: true },
      assignments: { type: Boolean, default: true },
      certificates: { type: Boolean, default: true },
      support: { type: Boolean, default: true },
      careerResources: { type: Boolean, default: true },
    },
    notes: { type: String, default: '' },
  },
}, {
  timestamps: true,
});

UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  // Only a *change* invalidates existing sessions — a brand-new document must
  // not reject the token issued moments later by its own login.
  if (!this.isNew) {
    this.passwordChangedAt = new Date();
  }
  next();
});

UserSchema.methods.matchPassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

// Alias: profile/reset flows referenced this name but only matchPassword existed.
UserSchema.methods.comparePassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

UserSchema.methods.isLocked = function () {
  return Boolean(this.lockUntil && this.lockUntil.getTime() > Date.now());
};

module.exports = mongoose.model('User', UserSchema);

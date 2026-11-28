import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      minlength: 3,
      maxlength: 30,
    },

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    // Mobile number given at sign-up (e.g. product-app registration), digits with an optional leading +
    mobile: {
      type: String,
      trim: true,
      maxlength: 20,
      default: undefined,
    },

    projectKey: {
      type: String,
      trim: true,
      default: "platform",
    },

    password: {
      type: String,
      required: false, // Important for external customers
      minlength: 6,
    },

    orgName: {
      type: String,
      minlength: 3,
      maxlength: 100,
      default: null,
    },

    // ROLE SYSTEM
    role: {
      type: String,
      enum: ["company", "distributor", "customer", "admin", "channel_partner", "staff"],
      default: "customer",
    },

    // Staff only: the company-dashboard modules this employee may use (see utils/staffAccess.js)
    permissions: {
      type: [String],
      default: undefined,
    },

    // The license this user OWNS (license pool)
    ownedLicenseId: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "License",
      },
    ],

    // The license this user USES
    activeLicenseId: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "License",
        default: null,
      },
    ],

    source: {
      type: String,
    },

    // ============ PARTNER PROGRAM TRACKING ============
    // Track how this user was created
    createdVia: {
      type: String,
      enum: ["manual", "partner_program"],
      default: "manual",
    },

    // Reference to the partner program application (if created via partner program)
    partnerProgramId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PartnerProgram",
      default: null,
    },

    // Who added this person from the dashboard (partners only see the people they added or serve)
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
      index: true,
    },

    // For channel partners: link to their parent distributor
    parentDistributor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },

    // Force password change on first login (for partner program users)
    mustChangePassword: {
      type: Boolean,
      default: false,
    },

    // Track if user is still using the default password "12345"
    isDefaultPassword: {
      type: Boolean,
      default: false,
    },
    // ================================================

    // Add to userSchema
    resetPasswordToken: {
      type: String,
      default: null,
    },
    resetPasswordExpires: {
      type: Date,
      default: null,
    },

    // Deactivation tracking
    isDeleted: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    deletedAt: {
      type: Date,
      default: null,
    },

    // The partner referral link that brought this customer in (first touch; referral.model.js)
    referredBy: {
      partnerId: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: undefined, index: true },
      linkId: { type: mongoose.Schema.Types.ObjectId, ref: "ReferralLink", default: undefined },
      code: { type: String, default: undefined },
      at: { type: Date, default: undefined },
    },

    // Set when this was a duplicate customer account folded into another (customerMerge.service.js)
    mergedInto: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: undefined,
    },
    mergedEmail: { type: String, default: undefined },

    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },

    // Billing details for GST invoices (optional; B2B customers enter their GSTIN)
    gstin: { type: String, default: null, uppercase: true, trim: true },
    stateCode: { type: String, default: null }, // 2-digit GST state code: sets the place of supply
    billingAddress: { type: String, default: null, maxlength: 500 },

    // Dashboard personalization (theme, background, widget layout); validated in preferences.controller
    preferences: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
    // The user's own background photo (data URL, resized in the browser); never sent with the profile
    backgroundImage: { type: String, default: undefined, select: false },

    // Bumped on password change, "log out everywhere" and deactivation;
    // tokens carrying an older version stop working
    tokenVersion: {
      type: Number,
      default: 0,
    },

    // Two-factor authentication (TOTP)
    mfaEnabled: {
      type: Boolean,
      default: false,
    },
    mfaSecret: {
      type: String,
      default: null,
      select: false,
    },
    mfaPendingSecret: {
      type: String,
      default: null,
      select: false,
    },
    mfaPendingName: { type: String, default: null, select: false },
    // Authenticator apps that may give the code (up to 5): any one of them signs in
    mfaDevices: {
      type: [
        {
          name: { type: String, trim: true, maxlength: 40 },
          secret: String,
          createdAt: { type: Date, default: Date.now },
          lastUsedAt: { type: Date, default: null },
        },
      ],
      default: undefined,
      select: false,
    },
    // One-time codes for signing in without the authenticator app (only hashes are kept)
    mfaBackupCodes: {
      type: [{ _id: false, hash: String, usedAt: { type: Date, default: null } }],
      default: undefined,
      select: false,
    },
    mfaBackupCodesAt: { type: Date, default: null },

    // Invitation to set a password (see services/invite.service.js); the link is kept only as a hash
    invite: {
      tokenHash: { type: String, default: null, select: false },
      expiresAt: { type: Date, default: null },
      sentAt: { type: Date, default: null },
      sentCount: { type: Number, default: 0 },
      invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: null },
      reason: { type: String, default: null },
      acceptedAt: { type: Date, default: null },
    },
    passwordChangedAt: { type: Date, default: null },
    emailVerifiedAt: { type: Date, default: null }, // set when they accept an invitation sent to it
  },
  {
    timestamps: true,
    // Credentials never leave the API, whichever controller serialises a user
    toJSON: {
      transform: (doc, ret) => {
        delete ret.password;
        delete ret.resetPasswordToken;
        delete ret.resetPasswordExpires;
        delete ret.mfaSecret;
        delete ret.mfaPendingSecret;
        delete ret.mfaPendingName;
        delete ret.mfaDevices;
        delete ret.mfaBackupCodes;
        if (ret.invite) delete ret.invite.tokenHash;
        delete ret.tokenVersion;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// An email is unique per organization and product project
userSchema.index({ tenantId: 1, projectKey: 1, email: 1 }, { unique: true });
userSchema.index({ role: 1, isDeleted: 1 });

// bcrypt work factor for new hashes; older, cheaper hashes are upgraded at the next sign-in
export const BCRYPT_ROUNDS = Math.min(14, Math.max(10, Number(process.env.BCRYPT_ROUNDS) || 12));
const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  // A hash is only stored as-is when the code says so (a product syncing its own hash);
  // anything else, whatever it looks like, is a password and gets hashed
  if (this.$locals.passwordIsHash) {
    if (typeof this.password !== "string" || !BCRYPT_HASH.test(this.password)) {
      return next(new Error("passwordHash must be a bcrypt hash"));
    }
  } else {
    this.password = await bcrypt.hash(String(this.password), BCRYPT_ROUNDS);
  }
  if (!this.isNew) this.passwordChangedAt = new Date();
  next();
});


userSchema.plugin(tenantPlugin);

export default mongoose.model("user", userSchema);
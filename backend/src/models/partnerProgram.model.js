import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const PartnerProgramSchema = new mongoose.Schema(
  {
    // CONTACT DETAILS
    contactInformation: {
      fullName: {
        type: String,
        required: true,
        trim: true,
      },
      email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
      },
      phone: {
        type: String,
        required: true,
        trim: true,
      },
    },

    // COMPANY DETAILS
    companyInformation: {
      companyName: {
        type: String,
        required: true,
        trim: true,
      },
      website: {
        type: String,
        trim: true,
      },
      country: {
        type: String,
        required: true,
        trim: true,
      },
      city: {
        type: String,
        required: true,
        trim: true,
      },
      // Indian state as entered (name or GST code); copied to the partner's stateCode
      state: {
        type: String,
        trim: true,
        default: null,
      },
    },

    // BUSINESS DETAILS
    businessDetails: {
      businessType: {
        type: String,
        required: true,
        enum: [
          "Technology",
          "Healthcare",
          "Finance",
          "Consulting",
          "Reseller",
          "Other",
        ],
      },

      yearsInBusiness: {
        type: String,
        required: true,
        enum: ["0-1", "1-3", "3-5", "5-10", "10+"],
      },

      numberOfEmployees: {
        type: String,
        required: true,
        enum: ["1-10", "11-50", "51-200", "201-500", "500+"],
      },

      existingClients: {
        type: Number,
        default: 0,
        min: 0,
      },
    },

    // PARTNERSHIP INTENT
    partnershipDetails: {
      joinAs: {
        type: String,
        required: true,
        enum: ["channel_partner", "distributor"],
      },

      motivation: {
        type: String,
        required: true,
        trim: true,
      },
    },

    // Approval Status
    approval: {
      // Only applicable for channel_partner applications
      distributor: {
        distributorId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "user",
        },

        assignedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "user", // company/admin user
        },
        assignedAt: Date,

        status: {
          type: String,
          enum: ["pending", "accepted", "rejected", "not_required"],
          default: "not_required", // Changed default
        },
        actionAt: Date,
        remarks: String,
      },

      // Always applicable
      company: {
        status: {
          type: String,
          enum: ["pending", "accepted", "rejected"],
          default: "pending",
        },
        actionBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "user",
        },
        actionAt: Date,
        remarks: String,
      },
    },

    // Created user id will be stored here
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
    },

    userCreated: {
      type: Boolean,
      default: false,
    },

    // Store default password (will persist until user changes it)
    defaultPassword: {
      type: String,
      select: false, // Don't return in queries by default
    },

    passwordEmailSent: {
      type: Boolean,
      default: false,
    },

    // source website eg. callifo, tally, meethub
    source: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

// Pre-save hook to set distributor approval status based on joinAs
PartnerProgramSchema.pre("save", function (next) {
  // If applying as distributor, set distributor approval to "not_required"
  if (this.partnershipDetails.joinAs === "distributor") {
    this.approval.distributor.status = "not_required";
  } else if (this.partnershipDetails.joinAs === "channel_partner") {
    // If channel_partner and distributor not assigned yet, set to pending
    if (!this.approval.distributor.distributorId) {
      this.approval.distributor.status = "pending";
    }
  }
  next();
});

// Virtual to check if application is ready for user creation
PartnerProgramSchema.virtual("isReadyForUserCreation").get(function () {
  const isDistributor = this.partnershipDetails.joinAs === "distributor";
  const isChannelPartner = this.partnershipDetails.joinAs === "channel_partner";

  if (isDistributor) {
    // For distributor: only company approval needed
    return this.approval.company.status === "accepted" && !this.userCreated;
  }

  if (isChannelPartner) {
    // For channel partner: both distributor and company approval needed
    return (
      this.approval.distributor.status === "accepted" &&
      this.approval.company.status === "accepted" &&
      !this.userCreated
    );
  }

  return false;
});

PartnerProgramSchema.plugin(tenantPlugin);

export const PartnerProgram = mongoose.model(
  "PartnerProgram",
  PartnerProgramSchema
);
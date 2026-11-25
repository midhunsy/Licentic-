/**
 * One license per customer per product: a customer who already has an active license for a product
 * can't be given another one for it, of any plan (nothing is created, queued or upgraded). A new one
 * can be given once the current one has ended. Used by allocation, bulk import and wallet activation.
 */
import License from "../models/license.model.js";

export const alreadyActiveMessage = (planName) =>
  `This user already has an active license under the ${planName || "current"} plan.`;

/** The customer's active license for this product (with its plan name), or null. */
export const findActiveLicense = ({ customerId, productId, session = null }) =>
  License.findOne({ ownerUserId: customerId, productId, status: "active" })
    .populate("licenseTypeId", "name")
    .session(session);

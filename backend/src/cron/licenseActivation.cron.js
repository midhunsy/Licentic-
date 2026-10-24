import cron from "../utils/lockedCron.js"; // node-cron with a cross-instance lock
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import { emitLicenseEvent } from "../services/webhook.service.js";

// Activates queued licenses whose start time has come. Expiry is owned by
// licenseExpiry.cron.js, which also sends the emails and cleans activeLicenseId.
export const startLicenseActivationCron = () => {
  cron.schedule("* * * * *", async () => {
    try {
      const now = new Date();

      const queuedLicenses = await License.find({
        status: "queued",
        isUpgrade: { $ne: true }, // ⛔ skip upgrades
        scheduledStartDate: { $lte: now },
      });

      for (const license of queuedLicenses) {
        const activeExists = await License.findOne({
          ownerUserId: license.ownerUserId,
          productId: license.productId,
          status: "active",
        });

        if (!activeExists) {
          // Targeted, conditional update: doesn't depend on every field of an older
          // document passing today's validation, and an overlapping run can't double-activate
          const activated = await License.updateOne(
            { _id: license._id, status: "queued" },
            { $set: { status: "active", activatedAt: now } }
          );
          if (activated.modifiedCount === 0) continue;

          // Add, never replace: the customer may hold licenses for other products
          await User.findByIdAndUpdate(license.ownerUserId, {
            $addToSet: { activeLicenseId: license._id },
          });

          console.log(
            `✅ Activated queued license ${license._id} for user ${license.ownerUserId}`
          );
          await emitLicenseEvent("license.activated", license._id);
        }
      }
    } catch (err) {
      console.error("❌ License Activation Cron Error:", err);
    }
  }, { name: "license-activation", description: "Activates queued licenses whose start time has come" });

  console.log("🕒 License activation cron started");
};

import { Client } from '@microsoft/microsoft-graph-client';
import { ClientSecretCredential } from '@azure/identity';
import { TokenCredentialAuthenticationProvider } from '@microsoft/microsoft-graph-client/authProviders/azureTokenCredentials/index.js';
import EmailOutbox from '../../models/emailOutbox.model.js';
import logger from '../../config/logger.config.js';

let graphClient;
let deliverOverride = null;

// Test seam: replace real delivery (the harness simulates Graph outages with it)
export const setEmailDelivery = (fn) => {
  deliverOverride = fn;
};

const getGraphClient = () => {
  if (!graphClient) {
    const requiredVars = ['MICROSOFT_TENANT_ID', 'MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET', 'EMAIL_FROM'];
    for (const varName of requiredVars) {
      if (!process.env[varName]) {
        throw new Error(`Missing required environment variable: ${varName}`);
      }
    }

    const credential = new ClientSecretCredential(
      process.env.MICROSOFT_TENANT_ID,
      process.env.MICROSOFT_CLIENT_ID,
      process.env.MICROSOFT_CLIENT_SECRET
    );

    const authProvider = new TokenCredentialAuthenticationProvider(credential, {
      scopes: ['https://graph.microsoft.com/.default'],
    });

    graphClient = Client.initWithMiddleware({ authProvider });
  }
  return graphClient;
};

// One delivery attempt through Microsoft Graph
const deliver = async ({ to, subject, html }) => {
  if (deliverOverride) return deliverOverride({ to, subject, html });

  const message = {
    subject,
    body: {
      contentType: 'HTML',
      content: html,
    },
    from: {
      emailAddress: {
        address: process.env.EMAIL_FROM,
        name: process.env.EMAIL_FROM_NAME || process.env.EMAIL_FROM,
      },
    },
    toRecipients: [
      {
        emailAddress: {
          address: to,
        },
      },
    ],
  };

  return getGraphClient()
    .api(`/users/${process.env.EMAIL_FROM}/sendMail`)
    .post({ message, saveToSentItems: false });
};

// Retry schedule after a failed attempt: 1 min, 5 min, 30 min, 2 h, 6 h, then give up
const BACKOFF_MS = [60e3, 5 * 60e3, 30 * 60e3, 2 * 3600e3, 6 * 3600e3];
export const MAX_ATTEMPTS = BACKOFF_MS.length + 1;

// Microsoft's error code with its message ("ErrorAccessDenied: Access is denied…"), for the outbox
export const emailErrorText = (error) => {
  const code = error?.code && error.code !== "Error" ? String(error.code) : error?.statusCode ? `HTTP ${error.statusCode}` : "";
  const message = String(error?.message || error || "Unknown error");
  return (code && !message.startsWith(code) ? `${code}: ${message}` : message).slice(0, 500);
};

// One delivery attempt with no queueing: System Settings' "Send a test email"
export const deliverNow = (mail) => deliver(mail);

const queueForRetry = async ({ to, subject, html }, error) => {
  try {
    await EmailOutbox.create({
      to,
      subject,
      html,
      attempts: 1,
      lastError: emailErrorText(error),
      nextAttemptAt: new Date(Date.now() + BACKOFF_MS[0]),
    });
    logger.warn('Email delivery failed, queued for retry', { to, subject });
  } catch (err) {
    logger.error('Email delivery failed and could not be queued', { to, subject, error: err.message });
  }
};

/**
 * sendMail tries once right away (callers keep their error handling: it still throws
 * on failure) and puts a failed message in the outbox so it's retried later.
 */
export const createTransporter = () => ({
  sendMail: async ({ to, subject, html }) => {
    try {
      return await deliver({ to, subject, html });
    } catch (error) {
      await queueForRetry({ to, subject, html }, error);
      throw error;
    }
  },
});

/**
 * Retries due outbox messages. Each one is claimed atomically, so overlapping
 * runs never send the same message twice. Returns counts for logging and tests.
 */
export const processEmailOutbox = async ({ limit = 50 } = {}) => {
  const result = { sent: 0, retried: 0, failed: 0 };

  // A worker that died mid-send leaves "sending" rows behind: hand them back after 10 minutes
  await EmailOutbox.updateMany(
    { status: 'sending', updatedAt: { $lte: new Date(Date.now() - 10 * 60e3) } },
    { $set: { status: 'pending' } }
  );

  for (let i = 0; i < limit; i++) {
    const item = await EmailOutbox.findOneAndUpdate(
      { status: 'pending', nextAttemptAt: { $lte: new Date() } },
      { $set: { status: 'sending' }, $inc: { attempts: 1 } },
      { sort: { nextAttemptAt: 1 }, new: true }
    );
    if (!item) break;

    try {
      await deliver({ to: item.to, subject: item.subject, html: item.html });
      await EmailOutbox.updateOne(
        { _id: item._id },
        { $set: { status: 'sent', sentAt: new Date(), finishedAt: new Date(), html: null, lastError: null } }
      );
      result.sent++;
    } catch (error) {
      const lastError = emailErrorText(error);
      if (item.attempts >= MAX_ATTEMPTS) {
        await EmailOutbox.updateOne(
          { _id: item._id },
          { $set: { status: 'failed', finishedAt: new Date(), html: null, lastError } }
        );
        logger.error('Email permanently failed after retries', { to: item.to, subject: item.subject, attempts: item.attempts });
        result.failed++;
      } else {
        const delay = BACKOFF_MS[Math.min(item.attempts - 1, BACKOFF_MS.length - 1)];
        await EmailOutbox.updateOne(
          { _id: item._id },
          { $set: { status: 'pending', nextAttemptAt: new Date(Date.now() + delay), lastError } }
        );
        result.retried++;
      }
    }
  }
  return result;
};

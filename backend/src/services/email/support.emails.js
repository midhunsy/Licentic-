// Help desk emails: the customer's acknowledgement and replies (with their private link), and the
// organization's notices of new tickets, customer replies and ratings.
import { createTransporter } from "./transporter.js";

const SENDER = { name: process.env.EMAIL_FROM_NAME, address: process.env.EMAIL_FROM };
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const para = (s) => esc(s).replace(/\n/g, "<br>");

const button = (href, label) =>
  href ? `<p style="margin:22px 0"><a href="${esc(href)}" style="background:#0066CC;color:#fff;padding:11px 18px;border-radius:6px;text-decoration:none">${esc(label)}</a></p>` : "";

const frame = (title, inner) => `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;line-height:1.6;color:#1F2937;background:#F3F4F6;padding:24px">
  <div style="max-width:580px;margin:0 auto;background:#fff;border-radius:12px;padding:26px">
    <h2 style="margin-top:0;color:#0066CC;font-size:19px">${esc(title)}</h2>${inner}
  </div></body></html>`;

const quote = (body, imageCount) =>
  body || imageCount
    ? `<div style="border-left:3px solid #CBD5E1;padding:6px 12px;margin:14px 0;color:#334155">${body ? para(body) : ""}${imageCount ? `<div style="color:#64748B;font-size:13px;margin-top:4px">${imageCount} image${imageCount === 1 ? "" : "s"} attached</div>` : ""}</div>`
    : "";

/**
 * kind: created | agent_reply | resolved | customer_reply | rated
 * audience: customer | organization
 */
export const sendSupportEmail = async ({ kind, audience, to, ticket, reference, link, deskLink, statusLabel, messageBody, imageCount, reopened }) => {
  const product = ticket.productId?.name ? ` · ${ticket.productId.name}` : "";
  const ref = `${reference} ${ticket.subject}`.trim();
  let subject;
  let html;

  if (audience === "customer") {
    if (kind === "created") {
      subject = `We've received your request ${reference}: ${ticket.subject}`;
      html = frame(`Request ${reference} received`, `<p>Hello ${esc(ticket.fullName)},</p>
        <p>Thanks for getting in touch${esc(product)}. Your request <b>${esc(ref)}</b> is with our support team; we'll reply here by email.</p>
        <p>You can follow it, add details or screenshots, and reply at any time:</p>${button(link, "View my request")}
        <p style="color:#6B7280;font-size:13px">Keep this link to yourself: anyone with it can see and answer this request.</p>`);
    } else if (kind === "agent_reply") {
      subject = `Reply to your request ${reference}: ${ticket.subject}`;
      html = frame(`New reply on ${reference}`, `<p>Hello ${esc(ticket.fullName)},</p><p>Our support team replied to <b>${esc(ref)}</b>:</p>
        ${quote(messageBody, imageCount)}${button(link, "Reply or see the conversation")}
        <p style="color:#6B7280;font-size:13px">Status: ${esc(statusLabel)}</p>`);
    } else if (kind === "resolved") {
      subject = `Your request ${reference} is resolved: how did we do?`;
      html = frame(`${reference} is resolved`, `<p>Hello ${esc(ticket.fullName)},</p>
        <p>We've marked <b>${esc(ref)}</b> as resolved.${messageBody ? " Our last note:" : ""}</p>${quote(messageBody, imageCount)}
        <p>Please tell us how we did (it takes a few seconds). Still not sorted? Just reply on the same page and we'll pick it up again.</p>
        ${button(link, "Rate the help / reply")}`);
    } else return;
  } else {
    if (kind === "created") {
      subject = `New support request ${reference}${product}: ${ticket.subject}`;
      html = frame(`New request ${reference}`, `<p><b>${esc(ticket.fullName)}</b> (${esc(ticket.email)}) raised <b>${esc(ref)}</b>${esc(product)} via ${esc(ticket.channel)}.</p>
        ${quote(ticket.message, imageCount)}${button(deskLink, "Open in Licentic")}`);
    } else if (kind === "customer_reply") {
      subject = `${reopened ? "Reopened" : "Customer replied"}: ${reference} ${ticket.subject}`;
      html = frame(`${esc(ticket.fullName)} replied on ${reference}`, `${reopened ? "<p><b>The request was reopened.</b></p>" : ""}${quote(messageBody, imageCount)}${button(deskLink, "Open in Licentic")}`);
    } else if (kind === "rated") {
      subject = `Rated ${ticket.rating?.score}/5: ${reference} ${ticket.subject}`;
      html = frame(`${reference} rated ${ticket.rating?.score} out of 5`, `<p>${esc(ticket.fullName)} rated the help on <b>${esc(ref)}</b> ${"★".repeat(ticket.rating?.score || 0)}${"☆".repeat(5 - (ticket.rating?.score || 0))}.</p>
        ${ticket.rating?.comment ? quote(ticket.rating.comment) : ""}${button(deskLink, "Open in Licentic")}`);
    } else return;
  }

  const transporter = createTransporter();
  await transporter.sendMail({ from: SENDER, to, subject, html });
};

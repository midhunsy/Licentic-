/**
 * Images attached to feedback. Products upload them to their own MinIO (or other S3-compatible)
 * bucket and send the object keys with the feedback (POST /api/v1/feedback "images"); Licentic
 * reads them from the bucket with the organization's storage settings and shows them in the
 * dashboard. The bucket stays private: images pass through Licentic, only to signed-in staff.
 *
 * Storage settings: the organization's own (Feedback → Image storage), else, for the main
 * organization, the server's MINIO_ENDPOINT / MINIO_ACCESS_KEY / MINIO_SECRET_KEY / MINIO_BUCKET
 * (MINIO_REGION, MINIO_BUCKETS for more buckets).
 */
import dns from "dns/promises";
import net from "net";
import FeedbackStorage from "../models/feedbackStorage.model.js";
import ApiError from "../utils/ApiError.js";
import { presignObject } from "../utils/s3Presign.js";
import { withoutTenantScope, getDefaultTenantId } from "../utils/tenantPlugin.js";

export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 10_000;
const BUCKET_RE = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;

// ---------------------------------------------------------------- references sent with feedback

const cleanKey = (key) => {
  const k = String(key || "").replace(/^\/+/, "").trim();
  if (!k || k.length > 1024 || /[\u0000-\u001f\u007f]/.test(k)) throw new ApiError(400, "Each image needs an object key (up to 1024 characters)");
  return k;
};
const cleanBucket = (bucket) => {
  if (bucket === undefined || bucket === null || bucket === "") return null;
  const b = String(bucket).trim();
  if (!BUCKET_RE.test(b)) throw new ApiError(400, `"${b.slice(0, 70)}" isn't a valid bucket name`);
  return b;
};
const decode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/**
 * Accepts up to 5 images, each one of:
 *   "feedback/2026/11/shot.png"                     a key in the organization's bucket
 *   "s3://bucket/feedback/shot.png"                 a key in a named bucket
 *   "https://minio.example.com/bucket/shot.png"     a path-style object URL
 *   { key, bucket?, name? }
 */
export const parseImageRefs = (input) => {
  if (input === undefined || input === null || input === "") return [];
  const list = Array.isArray(input) ? input : [input];
  if (list.length > MAX_IMAGES) throw new ApiError(400, `Up to ${MAX_IMAGES} images per feedback`);
  return list.map((item) => {
    if (item && typeof item === "object") {
      return {
        bucket: cleanBucket(item.bucket),
        key: cleanKey(item.key ?? item.objectKey ?? item.path),
        name: item.name ? String(item.name).trim().slice(0, 100) : null,
      };
    }
    const text = String(item ?? "").trim();
    const s3 = text.match(/^s3:\/\/([^/]+)\/(.+)$/i);
    if (s3) return { bucket: cleanBucket(s3[1]), key: cleanKey(s3[2]), name: null };
    if (/^https?:\/\//i.test(text)) {
      let url;
      try {
        url = new URL(text);
      } catch {
        throw new ApiError(400, "An image URL isn't valid");
      }
      const [bucket, ...rest] = url.pathname.replace(/^\/+/, "").split("/");
      if (!rest.length) throw new ApiError(400, "An image URL must be bucket/key on the storage server");
      return { bucket: cleanBucket(decode(bucket)), key: cleanKey(rest.map(decode).join("/")), name: null };
    }
    return { bucket: null, key: cleanKey(text), name: null };
  });
};

// ---------------------------------------------------------------- the organization's storage

const serverStorage = () => {
  const e = process.env;
  if (!e.MINIO_ENDPOINT || !e.MINIO_ACCESS_KEY || !e.MINIO_SECRET_KEY || !e.MINIO_BUCKET) return null;
  return {
    source: "server",
    endpoint: e.MINIO_ENDPOINT,
    region: e.MINIO_REGION || "us-east-1",
    bucket: e.MINIO_BUCKET,
    extraBuckets: String(e.MINIO_BUCKETS || "").split(",").map((b) => b.trim()).filter(Boolean),
    accessKey: e.MINIO_ACCESS_KEY,
    secretKey: e.MINIO_SECRET_KEY,
  };
};

const isMainOrganization = (tenantId) => !!getDefaultTenantId() && String(tenantId) === String(getDefaultTenantId());

/** The settings used for an organization's images (with the secret), or null. */
export const storageFor = async (tenantId) => {
  const own = await withoutTenantScope(() => FeedbackStorage.findOne({ tenantId }).select("+secretKey").lean());
  const main = isMainOrganization(tenantId);
  if (own) return { source: "organization", ...own, privateNetworkAllowed: main || process.env.FEEDBACK_STORAGE_ALLOW_PRIVATE === "true" };
  if (main) {
    const server = serverStorage();
    if (server) return { ...server, privateNetworkAllowed: true };
  }
  return null;
};

// Other organizations' storage must be on the internet, so it can't be used to reach this
// server's own network (databases, cloud metadata)
const PRIVATE_V4 = [
  [0x00000000, 8], [0x0a000000, 8], [0x64400000, 10], [0x7f000000, 8], [0xa9fe0000, 16],
  [0xac100000, 12], [0xc0a80000, 16], [0xc6120000, 15], [0xe0000000, 4],
];
const isPrivateAddress = (ip) => {
  if (net.isIPv4(ip)) {
    const n = ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
    return PRIVATE_V4.some(([base, bits]) => (n >>> (32 - bits)) === (base >>> (32 - bits)));
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateAddress(v6.slice(7));
  return v6 === "::1" || v6 === "::" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6);
};

const assertReachable = async (storage) => {
  let url;
  try {
    url = new URL(storage.endpoint);
  } catch {
    throw new ApiError(400, "The storage endpoint isn't a valid URL");
  }
  if (!["http:", "https:"].includes(url.protocol)) throw new ApiError(400, "The storage endpoint must start with http:// or https://");
  if (storage.privateNetworkAllowed) return;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => []);
  if (!addresses.length) throw new ApiError(502, "The storage server's name can't be found");
  if (addresses.some((a) => isPrivateAddress(a.address))) {
    throw new ApiError(400, "The storage endpoint must be a public address");
  }
};

const signedFetch = async (storage, { bucket, key, query }) => {
  await assertReachable(storage);
  const url = presignObject({
    endpoint: storage.endpoint,
    bucket,
    key,
    query,
    accessKey: storage.accessKey,
    secretKey: storage.secretKey,
    region: storage.region || "us-east-1",
    expires: 60,
  });
  try {
    return await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  } catch (err) {
    throw new ApiError(502, err?.name === "TimeoutError" ? "The storage server didn't answer in time" : "Can't reach the storage server");
  }
};

// Only raster images, recognized by their first bytes (SVG can carry scripts, so it's refused)
export const sniffImageType = (buf) => {
  if (buf.length >= 8 && buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 6 && buf.toString("ascii", 0, 4) === "GIF8") return "image/gif";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buf.length >= 2 && buf.toString("ascii", 0, 2) === "BM") return "image/bmp";
  if (buf.length >= 12 && buf.toString("ascii", 4, 12) === "ftypavif") return "image/avif";
  return null;
};

/** Reads one attached image: { buffer, contentType }. */
export const readImage = async (storage, ref) => {
  if (!storage) throw new ApiError(404, "Image storage isn't set up for this organization (Feedback → Image storage)");
  const bucket = ref.bucket || storage.bucket;
  const allowed = [storage.bucket, ...(storage.extraBuckets || [])];
  if (!allowed.includes(bucket)) throw new ApiError(403, `The image is in bucket "${bucket}", which isn't one of the organization's image buckets`);

  const res = await signedFetch(storage, { bucket, key: ref.key });
  if (res.status === 404) throw new ApiError(404, "The image isn't in the bucket (it may have been deleted)");
  if (res.status === 403) throw new ApiError(502, "The storage server refused access: check the access key and secret");
  if (!res.ok) throw new ApiError(502, `The storage server answered ${res.status}`);
  const declared = Number(res.headers.get("content-length") || 0);
  if (declared > MAX_IMAGE_BYTES) throw new ApiError(413, "The image is larger than 10 MB");
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_IMAGE_BYTES) throw new ApiError(413, "The image is larger than 10 MB");
  const contentType = sniffImageType(buffer);
  if (!contentType) throw new ApiError(415, "The file isn't a PNG, JPEG, GIF, WebP, BMP or AVIF image");
  return { buffer, contentType };
};

/** Checks the settings: can Licentic list the bucket (and read one key, when given)? */
export const testStorage = async (storage, key) => {
  const res = await signedFetch(storage, { bucket: storage.bucket, key: null, query: { "list-type": "2", "max-keys": "1" } });
  if (res.status === 403) return { ok: false, message: "Access refused: check the access key and secret, and that they may read the bucket" };
  if (res.status === 404) return { ok: false, message: `Bucket "${storage.bucket}" not found on that server` };
  if (res.status >= 300 && res.status < 400) return { ok: false, message: "The endpoint redirects elsewhere: use the storage server's own address" };
  if (!res.ok) return { ok: false, message: `The storage server answered ${res.status}` };
  if (!key) return { ok: true, message: `Connected: Licentic can read bucket "${storage.bucket}"` };
  const image = await readImage(storage, { bucket: null, key: cleanKey(key) });
  return { ok: true, message: `Connected, and "${key}" is a readable ${image.contentType.replace("image/", "").toUpperCase()} image` };
};

export const validateStorageInput = (body, existing) => {
  const endpoint = String(body.endpoint || "").trim().replace(/\/+$/, "");
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    throw new ApiError(400, "Enter the storage endpoint, e.g. https://minio.example.com:9000");
  }
  if (!["http:", "https:"].includes(url.protocol)) throw new ApiError(400, "The endpoint must start with http:// or https://");
  if (url.search || url.hash || url.username) throw new ApiError(400, "Enter just the server address, without a path query or credentials");
  const bucket = cleanBucket(body.bucket);
  if (!bucket) throw new ApiError(400, "Enter the bucket name");
  const extraBuckets = (Array.isArray(body.extraBuckets) ? body.extraBuckets : String(body.extraBuckets || "").split(","))
    .map((b) => String(b).trim())
    .filter(Boolean)
    .map(cleanBucket)
    .filter((b) => b !== bucket)
    .slice(0, 10);
  const accessKey = String(body.accessKey || "").trim();
  if (!accessKey || accessKey.length > 200) throw new ApiError(400, "Enter the access key");
  const secretKey = body.secretKey ? String(body.secretKey) : null;
  if (!secretKey && !existing) throw new ApiError(400, "Enter the secret key");
  if (secretKey && secretKey.length > 300) throw new ApiError(400, "The secret key is too long");
  const region = String(body.region || "us-east-1").trim().slice(0, 40) || "us-east-1";
  return { endpoint, bucket, extraBuckets: [...new Set(extraBuckets)], accessKey, region, ...(secretKey ? { secretKey } : {}) };
};

/**
 * Presigned GET URLs for S3-compatible storage (MinIO, AWS S3), AWS Signature Version 4 with
 * query-string authentication. Path-style addressing (https://host/bucket/key), which MinIO
 * uses by default. No SDK needed: the URL alone lets the server read one object for a short time.
 */
import crypto from "crypto";

const hmac = (key, data) => crypto.createHmac("sha256", key).update(data, "utf8").digest();
const sha256Hex = (data) => crypto.createHash("sha256").update(data, "utf8").digest("hex");

// RFC 3986: everything except A-Z a-z 0-9 - _ . ~ is percent-encoded (slashes in keys kept apart)
export const uriEncode = (value) =>
  encodeURIComponent(String(value)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const encodePath = (path) => path.split("/").map(uriEncode).join("/");

const amzDates = (date) => {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, ""); // 20130524T000000Z
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
};

/**
 * @param host        "minio.example.com:9000" (port only when not the default)
 * @param path        "/bucket/key/of/object.png" (unencoded)
 * @param query       extra query parameters to sign, e.g. { "list-type": "2" }
 */
export const presignUrl = ({ protocol = "https:", host, path, query = {}, accessKey, secretKey, region = "us-east-1", expires = 300, date = new Date(), method = "GET" }) => {
  const { amzDate, dateStamp } = amzDates(date);
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const params = {
    ...query,
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${accessKey}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expires),
    "X-Amz-SignedHeaders": "host",
  };
  const canonicalQuery = Object.keys(params)
    .sort()
    .map((k) => `${uriEncode(k)}=${uriEncode(params[k])}`)
    .join("&");
  const canonicalUri = encodePath(path);
  const canonicalRequest = [method, canonicalUri, canonicalQuery, `host:${host}`, "", "host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${secretKey}`, dateStamp), region), "s3"), "aws4_request");
  const signature = crypto.createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");
  return `${protocol}//${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
};

/** A presigned URL for one object, from an endpoint like "https://minio.example.com:9000". */
export const presignObject = ({ endpoint, bucket, key, accessKey, secretKey, region, expires, date, query }) => {
  const url = new URL(endpoint);
  const base = url.pathname.replace(/\/+$/, "");
  const objectPath = key ? `/${bucket}/${String(key).replace(/^\/+/, "")}` : `/${bucket}`;
  return presignUrl({ protocol: url.protocol, host: url.host, path: `${base}${objectPath}`, accessKey, secretKey, region, expires, date, query });
};

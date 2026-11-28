/**
 * A stand-in for MinIO in tests: answers presigned GETs only when the signature is what MinIO
 * would compute for its access key and secret, like the real server.
 *   GET /<bucket>?list-type=2   bucket listing (200 for known buckets, 404 otherwise)
 *   GET /<bucket>/<key>         the object (404 when missing)
 */
import http from "http";
import zlib from "zlib";
import { presignUrl } from "../utils/s3Presign.js";

export const FAKE_MINIO = { accessKey: "fake-minio-access", secretKey: "fake-minio-secret-0123456789" };

// A small visible PNG (a colour gradient), so the dashboard has something to show
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
const makePng = (w, h, [r1, g1, b1], [r2, g2, b2]) => {
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3);
    for (let x = 0; x < w; x++) {
      const t = (x + y) / (w + h);
      row[1 + x * 3] = Math.round(r1 + (r2 - r1) * t);
      row[2 + x * 3] = Math.round(g1 + (g2 - g1) * t);
      row[3 + x * 3] = Math.round(b1 + (b2 - b1) * t);
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};
export const PNG_BYTES = makePng(320, 200, [14, 165, 233], [124, 58, 237]);
const PHOTO_BYTES = makePng(240, 240, [16, 185, 129], [245, 158, 11]);

// "<bucket>/<key>"
const OBJECTS = {
  "feedback/feedback/shots/screen 1.png": { body: PNG_BYTES, type: "application/octet-stream" }, // uploaded without a type
  "feedback/page.svg": { body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), type: "image/svg+xml" },
  "extra/photo.png": { body: PHOTO_BYTES, type: "image/png" },
};
const BUCKETS = new Set(["feedback", "extra"]);

const xmlError = (res, status, code) => {
  res.writeHead(status, { "Content-Type": "application/xml" });
  res.end(`<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code></Error>`);
};

export const startFakeMinio = () =>
  new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const q = Object.fromEntries(url.searchParams);
      const [accessKey, dateStamp, region] = String(q["X-Amz-Credential"] || "").split("/");
      const signed = { ...q };
      delete signed["X-Amz-Signature"];
      const extra = Object.fromEntries(Object.entries(signed).filter(([k]) => !k.startsWith("X-Amz-")));
      const path = url.pathname.split("/").map(decodeURIComponent).join("/");
      const d = String(q["X-Amz-Date"] || "");
      const date = new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(9, 11)}:${d.slice(11, 13)}:${d.slice(13, 15)}Z`);
      const expected =
        accessKey === FAKE_MINIO.accessKey && dateStamp && !Number.isNaN(date.getTime())
          ? new URL(presignUrl({ protocol: "http:", host: req.headers.host, path, query: extra, accessKey, secretKey: FAKE_MINIO.secretKey, region, expires: Number(q["X-Amz-Expires"]), date })).searchParams.get("X-Amz-Signature")
          : null;
      if (!expected || expected !== q["X-Amz-Signature"]) return xmlError(res, 403, "SignatureDoesNotMatch");

      const [, bucket, ...rest] = path.split("/");
      if (!BUCKETS.has(bucket)) return xmlError(res, 404, "NoSuchBucket");
      if (!rest.length) {
        res.writeHead(200, { "Content-Type": "application/xml" });
        return res.end('<?xml version="1.0" encoding="UTF-8"?><ListBucketResult></ListBucketResult>');
      }
      const object = OBJECTS[`${bucket}/${rest.join("/")}`];
      if (!object) return xmlError(res, 404, "NoSuchKey");
      res.writeHead(200, { "Content-Type": object.type, "Content-Length": object.body.length });
      res.end(object.body);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, endpoint: `http://127.0.0.1:${server.address().port}` }));
  });

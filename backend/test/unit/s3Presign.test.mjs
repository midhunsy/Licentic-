// Presigned URLs must match what S3/MinIO compute, or every image request is refused
import { test } from "node:test";
import assert from "node:assert/strict";
const { presignUrl, presignObject, uriEncode } = await import("../../src/utils/s3Presign.js");

// The example from the AWS documentation ("Authenticating Requests: Using Query Parameters")
test("matches the AWS Signature Version 4 example for a presigned GET", () => {
  const url = presignUrl({
    protocol: "https:",
    host: "examplebucket.s3.amazonaws.com",
    path: "/test.txt",
    accessKey: "AKIAIOSFODNN7EXAMPLE",
    secretKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    region: "us-east-1",
    expires: 86400,
    date: new Date("2013-05-24T00:00:00Z"),
  });
  const u = new URL(url);
  assert.equal(u.searchParams.get("X-Amz-Credential"), "AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request");
  assert.equal(u.searchParams.get("X-Amz-Signature"), "aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
});

test("path-style object URL keeps the port and encodes the key", () => {
  const url = presignObject({
    endpoint: "http://minio.local:9000",
    bucket: "feedback",
    key: "tally/2026 11/shot (1).png",
    accessKey: "k",
    secretKey: "s",
    date: new Date("2026-11-28T10:00:00Z"),
  });
  assert.ok(url.startsWith("http://minio.local:9000/feedback/tally/2026%2011/shot%20%281%29.png?"), url);
  assert.equal(uriEncode("a b/c~"), "a%20b%2Fc~");
});

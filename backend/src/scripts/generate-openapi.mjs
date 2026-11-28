/**
 * Generates api-docs/openapi.json from the Express routes: mount points from app.js,
 * routes and their middleware from src/routes/*.js, request bodies from the Joi
 * schemas passed to validate(). Re-run after changing routes: npm run openapi
 *
 * The result is served at GET /api/docs/openapi.json (import it into Postman or Swagger Editor).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(__dirname, "..");
const OUT = path.resolve(SRC, "..", "api-docs", "openapi.json");

const read = (p) => fs.readFileSync(p, "utf8");

// ---------------------------------------------------------------- Joi -> JSON Schema
const joiToJsonSchema = (desc) => {
  if (!desc) return {};
  const flags = desc.flags || {};
  const rules = desc.rules || [];
  const rule = (name) => rules.find((r) => r.name === name)?.args;
  const out = {};

  switch (desc.type) {
    case "object": {
      out.type = "object";
      const props = {};
      const required = [];
      for (const [key, child] of Object.entries(desc.keys || {})) {
        props[key] = joiToJsonSchema(child);
        if (child.flags?.presence === "required") required.push(key);
      }
      out.properties = props;
      if (required.length) out.required = required;
      break;
    }
    case "array":
      out.type = "array";
      out.items = desc.items?.[0] ? joiToJsonSchema(desc.items[0]) : {};
      break;
    case "number":
      out.type = rules.some((r) => r.name === "integer") ? "integer" : "number";
      if (rule("min")) out.minimum = rule("min").limit;
      if (rule("max")) out.maximum = rule("max").limit;
      break;
    case "boolean":
      out.type = "boolean";
      break;
    case "date":
      out.type = "string";
      out.format = "date-time";
      break;
    case "string":
      out.type = "string";
      if (rules.some((r) => r.name === "email")) out.format = "email";
      if (rule("min")) out.minLength = rule("min").limit;
      if (rule("max")) out.maxLength = rule("max").limit;
      if (rule("pattern")?.regex) out.pattern = String(rule("pattern").regex).replace(/^\/|\/[a-z]*$/g, "");
      break;
    default:
      break;
  }
  const allowed = (desc.allow || []).filter((v) => v !== null && v !== "");
  if (flags.only && allowed.length) out.enum = allowed;
  if (flags.default !== undefined && typeof flags.default !== "object") out.default = flags.default;
  if (flags.description) out.description = flags.description;
  return out;
};

// Every exported Joi schema in src/schemas, by export name
const loadSchemas = async () => {
  const schemas = {};
  const dir = path.join(SRC, "schemas");
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".js"))) {
    try {
      const mod = await import(pathToFileURL(path.join(dir, file)).href);
      for (const [name, value] of Object.entries(mod)) {
        if (value && typeof value.describe === "function" && value.type) schemas[name] = joiToJsonSchema(value.describe());
      }
    } catch (err) {
      console.warn(`Skipping schema file ${file}: ${err.message}`);
    }
  }
  return schemas;
};

// ---------------------------------------------------------------- routes
const appSource = read(path.join(SRC, "app.js"));

// import xRoutes from "./routes/x.js" + app.use("/api/x", xRoutes)
const imports = {};
for (const m of appSource.matchAll(/import\s+(\w+)(?:\s*,\s*\{\s*(\w+)\s*\})?\s+from\s+"\.\/routes\/([\w.]+)"/g)) {
  imports[m[1]] = { file: m[3] };
  if (m[2]) imports[m[2]] = { file: m[3], named: true };
}
const mounts = [];
for (const m of appSource.matchAll(/app\.use\(\s*"([^"]+)"\s*,\s*(\w+)\s*\)/g)) {
  if (imports[m[2]]) mounts.push({ prefix: m[1], ...imports[m[2]], ident: m[2] });
}

const authFromMiddleware = (mw) => {
  const roles = [...mw.matchAll(/restrictTo\(([^)]*)\)/g)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((r) => r[1]));
  const company = /\.\.\.company\b/.test(mw) ? ["company"] : [];
  const platformAdmin = /\.\.\.platformAdmin\b/.test(mw) ? ["admin"] : [];
  const allRoles = [...roles, ...company, ...platformAdmin];
  if (/\bprotect\b|\.\.\.(company|platformAdmin|authenticated)\b/.test(mw)) return { kind: "bearer", roles: allRoles };
  if (/\b(verifyApiKey|requireApiKey)\b/.test(mw)) return { kind: "apiKey", roles: [] };
  if (/\bproductAuth\b/.test(mw)) return { kind: "bearerOrApiKey", roles: [] };
  if (/\boptionalAuth\b/.test(mw)) return { kind: "optional", roles: [] };
  return null;
};

const parseRouter = (file, wantNamed) => {
  const source = read(path.join(SRC, "routes", file));
  // Named export routers (alert.routes.js exports distributorRouter) share the file:
  // pick the router variable by name
  const routerVar = wantNamed ? source.match(/export const (\w+)\s*=\s*express\.Router\(\)/)?.[1] : "router";
  const varName = routerVar || "router";
  const routes = [];
  const commentedOut = (index) => /^\s*\/\//.test(source.slice(source.lastIndexOf("\n", index) + 1, index + 1));
  const useRe = new RegExp(`${varName}\\.use\\(([^;]*?)\\);`, "g");
  const routeRe = new RegExp(`${varName}\\.(get|post|put|patch|delete)\\(\\s*["'\`]([^"'\`]+)["'\`]\\s*,([\\s\\S]*?)\\);?\\s*(?=\\n\\s*(?:${varName}\\.|//|/\\*|export|$))`, "g");

  // Router-level middleware applies to the routes declared after it
  const uses = [...source.matchAll(useRe)].filter((m) => !commentedOut(m.index)).map((m) => ({ index: m.index, mw: m[1] }));
  for (const m of source.matchAll(routeRe)) {
    if (commentedOut(m.index)) continue;
    const inherited = uses.filter((u) => u.index < m.index).map((u) => u.mw).join(" ");
    const mw = `${inherited} ${m[3]}`;
    const before = source.slice(Math.max(0, m.index - 400), m.index);
    const comment = before.match(/\/\/\s*([^\n]+)\n\s*$/)?.[1] || before.match(/@desc\s+([^\n]+)\n[\s\S]*?\*\/\s*$/)?.[1];
    routes.push({
      method: m[1],
      path: m[2],
      auth: authFromMiddleware(mw),
      bodySchema: m[3].match(/\bvalidate\((\w+)\)/)?.[1] || null,
      summary: comment?.trim(),
    });
  }
  return routes;
};

const tagFor = (prefix, file) => {
  const base = file.replace(/\.(routes?|route)\.js$/, "").replace(/\.js$/, "");
  return base.charAt(0).toUpperCase() + base.slice(1);
};

const openApiPath = (p) => p.replace(/:(\w+)/g, "{$1}").replace(/\/+$/, "") || "/";

const build = async () => {
  const schemas = await loadSchemas();
  const paths = {};
  const usedSchemas = new Set();

  for (const mount of mounts) {
    for (const r of parseRouter(mount.file, mount.named)) {
      const full = openApiPath(`${mount.prefix}${r.path === "/" ? "" : r.path}`);
      // /api/user and /api/auth are the same router; document it once
      if (mount.prefix === "/api/auth") continue;
      const params = [...full.matchAll(/\{(\w+)\}/g)].map((p) => ({ name: p[1], in: "path", required: true, schema: { type: "string" } }));

      const op = {
        tags: [tagFor(mount.prefix, mount.file)],
        summary: r.summary || `${r.method.toUpperCase()} ${full}`,
        parameters: params.length ? params : undefined,
        responses: {
          200: { description: "Success" },
          400: { $ref: "#/components/responses/Error" },
          ...(r.auth && r.auth.kind !== "optional" ? { 401: { $ref: "#/components/responses/Error" }, 403: { $ref: "#/components/responses/Error" } } : {}),
          500: { $ref: "#/components/responses/Error" },
        },
      };
      if (r.auth?.kind === "bearer") op.security = [{ bearerAuth: [] }];
      if (r.auth?.kind === "apiKey") op.security = [{ apiKey: [] }];
      if (r.auth?.kind === "bearerOrApiKey") op.security = [{ bearerAuth: [] }, { apiKey: [] }];
      if (r.auth?.kind === "optional") op.security = [{}, { bearerAuth: [] }];
      if (!r.auth) op.security = [];
      // API v1 checks the organization key in its own router middleware
      if (full.startsWith("/api/v1/")) {
        op.security = [{ apiKey: [] }, { bearerAuth: [] }];
        op.tags = ["API v1 (integrations)"];
      }
      if (r.auth?.roles?.length) op.description = `Roles: ${[...new Set(r.auth.roles)].join(", ")}`;

      if (r.bodySchema && schemas[r.bodySchema]) {
        usedSchemas.add(r.bodySchema);
        op.requestBody = { required: true, content: { "application/json": { schema: { $ref: `#/components/schemas/${r.bodySchema}` } } } };
      } else if (["post", "put", "patch"].includes(r.method)) {
        op.requestBody = { required: false, content: { "application/json": { schema: { type: "object" } } } };
      }

      paths[full] ||= {};
      paths[full][r.method] = op;
    }
  }

  // Routes declared in app.js itself
  paths["/api/payment/webhook"] = {
    post: {
      tags: ["Payment"],
      summary: "Razorpay webhook (HMAC-SHA256 signature in X-Razorpay-Signature over the raw body)",
      security: [],
      requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
      responses: { 200: { description: "Processed or ignored" }, 400: { $ref: "#/components/responses/Error" } },
    },
  };
  paths["/api/external/register"] = {
    post: {
      tags: ["CustomerSync"],
      summary: "Sign-up from inside a product: customer + active free-plan license + password-setup email (no key needed; free plans only; 20/hour per IP)",
      security: [],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name", "email", "productId"],
              properties: {
                name: { type: "string", minLength: 3 },
                mobile: { type: "string", example: "9876543210" },
                email: { type: "string", format: "email" },
                productId: { type: "string", description: "The product's id or its code from the Products page" },
                plan: { type: "string", default: "Free", description: "Name of a free plan of that product" },
                ref: { type: "string", description: "A partner's referral code (from their link): credits the sign-up to that partner" },
              },
            },
          },
        },
      },
      responses: {
        201: { description: "Registered: { success, message, emailSent, user, license }" },
        400: { $ref: "#/components/responses/Error" },
        404: { description: "Unknown product or plan" },
        409: { description: "User already exists, or the plan has no units left" },
      },
    },
  };
  const supportForm = {
    type: "object",
    required: ["name", "email", "subject"],
    properties: {
      name: { type: "string" },
      email: { type: "string", format: "email" },
      subject: { type: "string" },
      message: { type: "string" },
      category: { type: "string" },
      images: { type: "array", items: { type: "string", description: "data:image/png;base64,..." }, maxItems: 5 },
    },
  };
  paths["/api/public/support/{code}"] = {
    post: {
      tags: ["Support"],
      summary: "A product website's support form or widget raises a ticket (no key; 10/hour per visitor) -> { reference, url }",
      security: [],
      parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }],
      requestBody: { required: true, content: { "application/json": { schema: supportForm } } },
      responses: { 201: { description: "Ticket raised" }, 400: { $ref: "#/components/responses/Error" }, 404: { description: "Unknown product" } },
    },
  };
  paths["/api/public/support/t/{token}"] = {
    get: { tags: ["Support"], summary: "The customer's private page for a ticket (conversation without internal notes)", security: [], parameters: [{ name: "token", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Ticket" }, 404: { description: "Invalid link" } } },
  };
  paths["/api/public/support/t/{token}/messages"] = {
    post: { tags: ["Support"], summary: "The customer replies (reopens a waiting or resolved ticket) { message, images? }", security: [], parameters: [{ name: "token", in: "path", required: true, schema: { type: "string" } }], responses: { 201: { description: "Sent" }, 409: { description: "Closed" } } },
  };
  paths["/api/public/support/t/{token}/feedback"] = {
    post: { tags: ["Support"], summary: "The customer rates the help once resolved { rating 1-5, comment? }", security: [], parameters: [{ name: "token", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Saved" }, 409: { description: "Not resolved yet" } } },
  };
  paths["/health"] = { get: { tags: ["Health"], summary: "Liveness", security: [], responses: { 200: { description: "Process is up" } } } };
  paths["/health/ready"] = {
    get: {
      tags: ["Health"],
      summary: "Readiness (database reachable)",
      security: [],
      responses: { 200: { description: "Ready" }, 503: { description: "Database unreachable" } },
    },
  };

  const sortedPaths = Object.fromEntries(Object.entries(paths).sort(([a], [b]) => a.localeCompare(b)));
  const pkg = JSON.parse(read(path.resolve(SRC, "..", "package.json")));

  return {
    openapi: "3.0.3",
    info: {
      title: "Licentic License Management API",
      version: pkg.version,
      description:
        "Generated from the route definitions (npm run openapi). Authenticate dashboard users with a Bearer access token " +
        "(POST /api/user/login, refreshed via POST /api/user/refresh); product backends send their organization API key in x-api-key. " +
        "Every response carries X-Request-Id; quote it when reporting a problem.",
    },
    servers: [{ url: "/" }],
    paths: sortedPaths,
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
        apiKey: { type: "apiKey", in: "header", name: "x-api-key" },
      },
      responses: {
        Error: {
          description: "Error",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { success: { type: "boolean", example: false }, message: { type: "string" }, requestId: { type: "string" } },
              },
            },
          },
        },
      },
      schemas: Object.fromEntries([...usedSchemas].sort().map((n) => [n, schemas[n]])),
    },
  };
};

const spec = await build();
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(spec, null, 2)}\n`);
const opCount = Object.values(spec.paths).reduce((n, p) => n + Object.keys(p).length, 0);
console.log(`Wrote ${path.relative(process.cwd(), OUT)}: ${opCount} operations, ${Object.keys(spec.components.schemas).length} schemas`);

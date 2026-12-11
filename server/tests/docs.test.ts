import { existsSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import YAML from "yaml";

let app: Express;
const webDistDir = join(__dirname, "../../web/dist");
const webIndexHtml = join(webDistDir, "index.html");
let createdWebIndex = false;

beforeAll(async () => {
  if (!existsSync(webIndexHtml)) {
    mkdirSync(webDistDir, { recursive: true });
    writeFileSync(webIndexHtml, "<!DOCTYPE html><html><body>Tasklist App</body></html>");
    createdWebIndex = true;
  }
  process.env.DB_PATH = join(mkdtempSync(join(tmpdir(), "tasklist-docs-")), "test.db");
  const mod = await import("../src/app");
  app = mod.createApp();
});

afterAll(() => {
  if (createdWebIndex && existsSync(webIndexHtml)) {
    unlinkSync(webIndexHtml);
  }
});

describe("OpenAPI specification delivery (TAS-34, TAS-37)", () => {
  it("delivers openapi.yaml with valid YAML syntax and matching content", async () => {
    const res = await request(app).get("/docs/openapi.yaml");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/yaml/);

    const parsed = YAML.parse(res.text);
    expect(parsed.openapi).toBe("3.1.0");

    // Path coverage
    expect(parsed.paths).toHaveProperty("/api/lists");
    expect(parsed.paths).toHaveProperty("/api/lists/{listId}/tasks");
    expect(parsed.paths).toHaveProperty("/api/tasks/{id}");
    expect(parsed.paths).toHaveProperty("/api/tasks/{id}/complete");
    expect(parsed.paths).toHaveProperty("/api/tasks/{id}/reopen");
    expect(parsed.paths).toHaveProperty("/healthz");
    expect(parsed.paths).toHaveProperty("/metrics");

    // Component schemas coverage
    const schemas = parsed.components.schemas;
    expect(schemas).toHaveProperty("ErrorResponse");
    expect(schemas).toHaveProperty("List");
    expect(schemas).toHaveProperty("Task");
    expect(schemas).toHaveProperty("ListCollection");
    expect(schemas).toHaveProperty("TaskCollection");
    expect(schemas).toHaveProperty("CreateListRequest");
    expect(schemas).toHaveProperty("CreateTaskRequest");
    expect(schemas).toHaveProperty("PatchTaskRequest");

    // Check ErrorResponse error codes enum (TAS-34)
    expect(schemas.ErrorResponse.properties.error.properties.code.enum).toEqual([
      "validation_error",
      "not_found",
      "already_done",
      "already_open",
      "rate_limited",
      "internal_error",
    ]);

    // Check CreateTaskRequest allows nullable dueDate (LIVE-3, LIVE-5)
    expect(schemas.CreateTaskRequest.properties.dueDate.type).toEqual(["string", "null"]);

    // Compare with raw file on disk
    const diskContent = readFileSync(join(__dirname, "../../docs/openapi.yaml"), "utf-8");
    expect(res.text).toBe(diskContent);
  });

  it("converts ENOENT error to standard 404 AppError JSON when spec file is missing", async () => {
    process.env.OPENAPI_SPEC_PATH = "/nonexistent/docs/openapi.yaml";
    try {
      const res = await request(app).get("/docs/openapi.yaml");
      expect(res.status).toBe(404);
      expect(res.headers["content-type"]).toMatch(/json/);
      expect(res.body).toEqual({
        error: {
          code: "not_found",
          message: "Specification file not found",
        },
      });
    } finally {
      delete process.env.OPENAPI_SPEC_PATH;
    }
  });
});

describe("Swagger UI documentation routing and assets (TAS-35, TAS-37)", () => {
  it("serves custom Swagger UI HTML at GET /docs/", async () => {
    const res = await request(app).get("/docs/");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/html/);
    expect(res.text).toContain('<div id="swagger-ui"></div>');
    expect(res.text).toContain("SwaggerUIBundle");
    expect(res.text).toContain('href="/docs/swagger-ui.css"');
    expect(res.text).toContain('src="/docs/swagger-ui-bundle.js"');
    expect(res.text).toContain('src="/docs/swagger-ui-standalone-preset.js"');

    // Asserts all assets load locally without external CDNs
    expect(res.text).not.toContain("unpkg.com");
    expect(res.text).not.toContain("cdnjs.cloudflare.com");
    expect(res.text).not.toContain("cdn.jsdelivr.net");
    expect(res.text).not.toMatch(/https?:\/\//);
  });

  it("serves custom Swagger UI HTML at GET /docs/index.html", async () => {
    const res = await request(app).get("/docs/index.html");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/html/);
    expect(res.text).toContain('<div id="swagger-ui"></div>');
    expect(res.text).toContain("SwaggerUIBundle");
  });

  it("redirects GET /docs to /docs/ with HTTP 302 using req.originalUrl", async () => {
    const res = await request(app).get("/docs");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/docs/");
  });

  it("serves static assets locally from swagger-ui-dist", async () => {
    const cssRes = await request(app).get("/docs/swagger-ui.css");
    expect(cssRes.status).toBe(200);
    expect(cssRes.headers["content-type"]).toMatch(/css/);

    const bundleRes = await request(app).get("/docs/swagger-ui-bundle.js");
    expect(bundleRes.status).toBe(200);
    expect(bundleRes.headers["content-type"]).toMatch(/javascript/);
  });

  it("returns standard 404 JSON for non-existent doc routes without rendering SPA", async () => {
    const res = await request(app).get("/docs/nonexistent-doc-path");
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.body).toEqual({
      error: {
        code: "not_found",
        message: "Resource not found",
      },
    });
    expect(res.text).not.toContain("Tasklist App");
  });

  it("preserves React SPA routing for client routes like /lists/some-uuid", async () => {
    const res = await request(app).get("/lists/123e4567-e89b-12d3-a456-426614174000");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/html/);
    expect(res.text).toContain("Tasklist App");
  });

  it("enforces scoped CSP on docs routes while keeping strict default-src 'self' on API routes", async () => {
    const docsRes = await request(app).get("/docs/");
    const docsCsp = docsRes.headers["content-security-policy"];
    expect(docsCsp).toBeDefined();
    expect(docsCsp).toContain("script-src 'self' 'unsafe-inline'");
    expect(docsCsp).toContain("style-src 'self' 'unsafe-inline'");
    expect(docsCsp).toContain("img-src 'self' data:");

    const apiRes = await request(app).get("/api/lists");
    expect(apiRes.headers["content-security-policy"]).toBe("default-src 'self'");

    const healthRes = await request(app).get("/healthz");
    expect(healthRes.headers["content-security-policy"]).toBe("default-src 'self'");
  });
});

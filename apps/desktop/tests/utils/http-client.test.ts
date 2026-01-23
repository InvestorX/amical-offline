import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Note: This test file uses inline mocking to avoid dependencies on the full test setup
// which has issues with native modules (@amical/whisper-wrapper)

describe("http-client proxy utilities", () => {
  const originalPlatform = process.platform;
  // Store original proxy-related env vars
  const originalProxyEnvVars: Record<string, string | undefined> = {};

  beforeEach(() => {
    vi.clearAllMocks();
    // Save and clear proxy-related env vars
    const proxyVars = ["HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy", "NO_PROXY", "no_proxy"];
    for (const key of proxyVars) {
      originalProxyEnvVars[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    // Restore proxy-related env vars
    for (const [key, value] of Object.entries(originalProxyEnvVars)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    // Reset modules to clear cached proxy agent
    vi.resetModules();
  });

  describe("getProxyConfig - environment variable detection", () => {
    it("should return empty config when no proxy is configured", async () => {
      // Mock the modules
      vi.doMock("electron", () => ({
        app: { getVersion: vi.fn(() => "1.0.0-test") },
      }));
      vi.doMock("undici", () => ({
        EnvHttpProxyAgent: vi.fn(() => ({})),
        fetch: vi.fn(),
      }));
      vi.doMock("child_process", () => ({
        execSync: vi.fn(() => {
          throw new Error("Registry not found");
        }),
      }));

      const { getProxyConfig } = await import("../../src/utils/http-client");
      const config = getProxyConfig();
      expect(config.httpProxy).toBeUndefined();
      expect(config.httpsProxy).toBeUndefined();
      expect(config.noProxy).toBeUndefined();
    });

    it("should read HTTP_PROXY from environment", async () => {
      process.env.HTTP_PROXY = "http://proxy.example.com:8080";

      vi.doMock("electron", () => ({
        app: { getVersion: vi.fn(() => "1.0.0-test") },
      }));
      vi.doMock("undici", () => ({
        EnvHttpProxyAgent: vi.fn(() => ({})),
        fetch: vi.fn(),
      }));
      vi.doMock("child_process", () => ({
        execSync: vi.fn(() => {
          throw new Error("Registry not found");
        }),
      }));

      const { getProxyConfig } = await import("../../src/utils/http-client");
      const config = getProxyConfig();
      expect(config.httpProxy).toBe("http://proxy.example.com:8080");
    });

    it("should read HTTPS_PROXY from environment", async () => {
      process.env.HTTPS_PROXY = "http://secure-proxy.example.com:8080";

      vi.doMock("electron", () => ({
        app: { getVersion: vi.fn(() => "1.0.0-test") },
      }));
      vi.doMock("undici", () => ({
        EnvHttpProxyAgent: vi.fn(() => ({})),
        fetch: vi.fn(),
      }));
      vi.doMock("child_process", () => ({
        execSync: vi.fn(() => {
          throw new Error("Registry not found");
        }),
      }));

      const { getProxyConfig } = await import("../../src/utils/http-client");
      const config = getProxyConfig();
      expect(config.httpsProxy).toBe("http://secure-proxy.example.com:8080");
    });

    it("should read lowercase http_proxy from environment", async () => {
      process.env.http_proxy = "http://lowercase-proxy.example.com:8080";

      vi.doMock("electron", () => ({
        app: { getVersion: vi.fn(() => "1.0.0-test") },
      }));
      vi.doMock("undici", () => ({
        EnvHttpProxyAgent: vi.fn(() => ({})),
        fetch: vi.fn(),
      }));
      vi.doMock("child_process", () => ({
        execSync: vi.fn(() => {
          throw new Error("Registry not found");
        }),
      }));

      const { getProxyConfig } = await import("../../src/utils/http-client");
      const config = getProxyConfig();
      expect(config.httpProxy).toBe("http://lowercase-proxy.example.com:8080");
    });

    it("should prefer uppercase HTTP_PROXY over lowercase", async () => {
      process.env.HTTP_PROXY = "http://upper-proxy.example.com:8080";
      process.env.http_proxy = "http://lower-proxy.example.com:8080";

      vi.doMock("electron", () => ({
        app: { getVersion: vi.fn(() => "1.0.0-test") },
      }));
      vi.doMock("undici", () => ({
        EnvHttpProxyAgent: vi.fn(() => ({})),
        fetch: vi.fn(),
      }));
      vi.doMock("child_process", () => ({
        execSync: vi.fn(() => {
          throw new Error("Registry not found");
        }),
      }));

      const { getProxyConfig } = await import("../../src/utils/http-client");
      const config = getProxyConfig();
      expect(config.httpProxy).toBe("http://upper-proxy.example.com:8080");
    });

    it("should read NO_PROXY from environment", async () => {
      process.env.NO_PROXY = "localhost,127.0.0.1,.local";

      vi.doMock("electron", () => ({
        app: { getVersion: vi.fn(() => "1.0.0-test") },
      }));
      vi.doMock("undici", () => ({
        EnvHttpProxyAgent: vi.fn(() => ({})),
        fetch: vi.fn(),
      }));
      vi.doMock("child_process", () => ({
        execSync: vi.fn(() => {
          throw new Error("Registry not found");
        }),
      }));

      const { getProxyConfig } = await import("../../src/utils/http-client");
      const config = getProxyConfig();
      expect(config.noProxy).toBe("localhost,127.0.0.1,.local");
    });
  });

  describe("getUserAgent", () => {
    it("should return a properly formatted user agent string", async () => {
      vi.doMock("electron", () => ({
        app: { getVersion: vi.fn(() => "1.0.0-test") },
      }));
      vi.doMock("undici", () => ({
        EnvHttpProxyAgent: vi.fn(() => ({})),
        fetch: vi.fn(),
      }));
      vi.doMock("child_process", () => ({
        execSync: vi.fn(() => {
          throw new Error("Registry not found");
        }),
      }));

      const { getUserAgent } = await import("../../src/utils/http-client");
      const userAgent = getUserAgent();
      expect(userAgent).toMatch(/^amical-desktop\/.+\s\(.+\)$/);
    });
  });

  describe("proxyFetch", () => {
    it("should call undici fetch with dispatcher", async () => {
      const mockFetch = vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
        }),
      );

      vi.doMock("electron", () => ({
        app: { getVersion: vi.fn(() => "1.0.0-test") },
      }));
      vi.doMock("undici", () => ({
        EnvHttpProxyAgent: vi.fn(() => ({ mockDispatcher: true })),
        fetch: mockFetch,
      }));
      vi.doMock("child_process", () => ({
        execSync: vi.fn(() => {
          throw new Error("Registry not found");
        }),
      }));

      const { proxyFetch } = await import("../../src/utils/http-client");
      await proxyFetch("https://example.com");

      expect(mockFetch).toHaveBeenCalledWith(
        "https://example.com",
        expect.objectContaining({
          dispatcher: expect.objectContaining({ mockDispatcher: true }),
        }),
      );
    });

    it("should pass request options to undici fetch", async () => {
      const mockFetch = vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
        }),
      );

      vi.doMock("electron", () => ({
        app: { getVersion: vi.fn(() => "1.0.0-test") },
      }));
      vi.doMock("undici", () => ({
        EnvHttpProxyAgent: vi.fn(() => ({ mockDispatcher: true })),
        fetch: mockFetch,
      }));
      vi.doMock("child_process", () => ({
        execSync: vi.fn(() => {
          throw new Error("Registry not found");
        }),
      }));

      const { proxyFetch } = await import("../../src/utils/http-client");
      await proxyFetch("https://example.com", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ test: true }),
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "https://example.com",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ test: true }),
          dispatcher: expect.objectContaining({ mockDispatcher: true }),
        }),
      );
    });
  });
});


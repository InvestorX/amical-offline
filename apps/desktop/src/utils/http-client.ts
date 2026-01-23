import { app } from "electron";
import { EnvHttpProxyAgent, Dispatcher, fetch as undiciFetch } from "undici";
import { execSync } from "child_process";
import { getPlatformDisplayName, isWindows } from "./platform";

/**
 * Get the User-Agent string for HTTP requests
 * Format: amical-desktop/{version} ({platform})
 * Example: amical-desktop/0.1.3 (macOS)
 */
export function getUserAgent(): string {
  const version = app.getVersion();
  const platform = getPlatformDisplayName();
  return `amical-desktop/${version} (${platform})`;
}

/**
 * Proxy configuration interface
 */
export interface ProxyConfig {
  httpProxy?: string;
  httpsProxy?: string;
  noProxy?: string;
}

/**
 * Get proxy settings from Windows registry.
 * Reads from HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings
 */
function getWindowsProxyFromRegistry(): ProxyConfig | null {
  if (!isWindows()) {
    return null;
  }

  try {
    // Check if proxy is enabled
    const proxyEnableResult = execSync(
      'reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyEnable',
      { encoding: "utf8", timeout: 5000 },
    );

    // Parse ProxyEnable value (0x0 = disabled, 0x1 = enabled)
    const enableMatch = proxyEnableResult.match(/ProxyEnable\s+REG_DWORD\s+(0x[0-9a-fA-F]+)/);
    if (!enableMatch || enableMatch[1] === "0x0") {
      return null; // Proxy is disabled
    }

    // Get proxy server
    const proxyServerResult = execSync(
      'reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyServer',
      { encoding: "utf8", timeout: 5000 },
    );

    const serverMatch = proxyServerResult.match(/ProxyServer\s+REG_SZ\s+(.+)/);
    if (!serverMatch) {
      return null;
    }

    const proxyServer = serverMatch[1].trim();

    // Get proxy override (NoProxy equivalent)
    let noProxy: string | undefined;
    try {
      const proxyOverrideResult = execSync(
        'reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyOverride',
        { encoding: "utf8", timeout: 5000 },
      );
      const overrideMatch = proxyOverrideResult.match(/ProxyOverride\s+REG_SZ\s+(.+)/);
      if (overrideMatch) {
        // Convert Windows format (semicolon-separated) to standard format (comma-separated)
        noProxy = overrideMatch[1].trim().replace(/;/g, ",");
      }
    } catch {
      // ProxyOverride may not exist, which is fine
    }

    // Parse proxy server - it may be in format "http=proxy:port;https=proxy:port" or "proxy:port"
    let httpProxy: string | undefined;
    let httpsProxy: string | undefined;

    if (proxyServer.includes("=")) {
      // Multiple protocol-specific proxies
      const parts = proxyServer.split(";");
      for (const part of parts) {
        const [protocol, server] = part.split("=");
        if (protocol?.toLowerCase() === "http" && server) {
          httpProxy = server.startsWith("http://") ? server : `http://${server}`;
        } else if (protocol?.toLowerCase() === "https" && server) {
          httpsProxy = server.startsWith("http://") ? server : `http://${server}`;
        }
      }
    } else {
      // Single proxy for all protocols
      const proxy = proxyServer.startsWith("http://") ? proxyServer : `http://${proxyServer}`;
      httpProxy = proxy;
      httpsProxy = proxy;
    }

    if (!httpProxy && !httpsProxy) {
      return null;
    }

    return { httpProxy, httpsProxy, noProxy };
  } catch {
    // Registry access failed - likely no proxy configured or access denied
    return null;
  }
}

/**
 * Get proxy configuration from environment variables or Windows system settings.
 * 
 * Priority order:
 * 1. Environment variables (HTTP_PROXY, HTTPS_PROXY, http_proxy, https_proxy, NO_PROXY, no_proxy)
 * 2. Windows registry settings (only on Windows)
 */
export function getProxyConfig(): ProxyConfig {
  // Check environment variables first (standard names and lowercase variants)
  const httpProxy =
    process.env.HTTP_PROXY || process.env.http_proxy || undefined;
  const httpsProxy =
    process.env.HTTPS_PROXY || process.env.https_proxy || undefined;
  const noProxy = process.env.NO_PROXY || process.env.no_proxy || undefined;

  // If environment variables are set, use them
  if (httpProxy || httpsProxy) {
    return { httpProxy, httpsProxy, noProxy };
  }

  // On Windows, try to read from registry if no environment variables are set
  if (isWindows()) {
    const windowsProxy = getWindowsProxyFromRegistry();
    if (windowsProxy) {
      return windowsProxy;
    }
  }

  return { httpProxy, httpsProxy, noProxy };
}

// Flag to track if proxy env vars have been ensured
let proxyEnvVarsEnsured = false;

/**
 * Set proxy environment variables based on the current configuration.
 * This is useful for ensuring undici's EnvHttpProxyAgent can read the proxy settings.
 * This function is called once during initialization.
 */
function ensureProxyEnvVars(): void {
  if (proxyEnvVarsEnsured) {
    return;
  }

  const config = getProxyConfig();

  // Only set env vars if they're not already set (to avoid overriding user's explicit settings)
  if (config.httpProxy && !process.env.HTTP_PROXY && !process.env.http_proxy) {
    process.env.HTTP_PROXY = config.httpProxy;
  }
  if (config.httpsProxy && !process.env.HTTPS_PROXY && !process.env.https_proxy) {
    process.env.HTTPS_PROXY = config.httpsProxy;
  }
  if (config.noProxy && !process.env.NO_PROXY && !process.env.no_proxy) {
    process.env.NO_PROXY = config.noProxy;
  }

  proxyEnvVarsEnsured = true;
}

// Lazily initialized proxy agent
let proxyAgent: Dispatcher | null = null;

/**
 * Get or create a proxy-aware HTTP dispatcher.
 * Uses undici's EnvHttpProxyAgent which automatically respects HTTP_PROXY, HTTPS_PROXY, and NO_PROXY.
 */
export function getProxyDispatcher(): Dispatcher {
  if (!proxyAgent) {
    // Ensure proxy environment variables are set (including from Windows registry)
    ensureProxyEnvVars();
    proxyAgent = new EnvHttpProxyAgent();
  }
  return proxyAgent;
}

/**
 * Proxy-aware fetch function.
 * Automatically uses proxy settings from environment variables or Windows system settings.
 * 
 * @param url - The URL to fetch
 * @param init - Fetch options (same as standard fetch)
 * @returns Promise<Response> - undici's Response type which is compatible with the standard Response interface
 */
export async function proxyFetch(
  url: string | URL,
  init?: RequestInit,
): Promise<Response> {
  const dispatcher = getProxyDispatcher();
  const response = await undiciFetch(url, {
    ...init,
    dispatcher,
  } as Parameters<typeof undiciFetch>[1]);
  // undici's Response is compatible with the standard Response interface
  return response as Response;
}

/**
 * Remote device view: URL to open "device view" (dev: connect UI; later: noVNC).
 * MVP stub.
 */

/**
 * Return the URL the user can open to view or interact with the device.
 * In dev: points to the connect UI with optional domain. In prod: would be noVNC or similar.
 */
export function getDeviceViewUrl(options: {
  baseUrl: string;
  domain?: string;
  deviceId?: string;
}): string {
  const { baseUrl, domain } = options;
  const path = "/app/browser/connect";
  const url = new URL(path, baseUrl);
  if (domain) url.searchParams.set("domain", domain);
  return url.toString();
}

/**
 * Persistent device ID stored in localStorage.
 *
 * This is a stable identifier tied to the browser, not the session.
 * It allows the server to restore the same UUID when the user reloads
 * or navigates away — the server finds the old user record by deviceId
 * and reconnects them with the same UUID, preserving room continuity.
 */

const DEVICE_KEY = "anonchat_device_id";

/**
 * Returns the device ID for this browser.
 * Creates and stores one if it doesn't exist yet.
 */
export function getDeviceId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

/**
 * Wipes the device ID.
 * Call on sign-out so the next join creates a completely fresh identity.
 */
export function clearDeviceId(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem(DEVICE_KEY);
  }
}

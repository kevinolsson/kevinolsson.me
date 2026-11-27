/**
 * The site doesn't use a service worker. This removes any that an older version
 * of the site may have left registered in a visitor's browser.
 */
export function unregister(): void {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.ready.then(registration => {
      registration.unregister();
    });
  }
}

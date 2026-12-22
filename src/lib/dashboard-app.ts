/**
 * Head tags that make the Control dashboard installable on a phone's home screen.
 * Added only by the management routes, so the public store is never offered as "the app".
 */
export const DASHBOARD_APP_LINKS = [{ rel: "manifest", href: "/dashboard.webmanifest" }];

export const DASHBOARD_APP_META = [
  { name: "mobile-web-app-capable", content: "yes" },
  { name: "apple-mobile-web-app-capable", content: "yes" },
  { name: "apple-mobile-web-app-title", content: "Foxy Control" },
];

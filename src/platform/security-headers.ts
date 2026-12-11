type SecurityHeadersOptions = {
  storageOrigin?: string;
  isDevelopment: boolean;
};

const SELF = "'self'";
// cacheComponents impide los nonces: Next y next-themes necesitan scripts en línea (SP-06).
const UNSAFE_INLINE = "'unsafe-inline'";
// React usa eval en desarrollo para reconstruir los errores del servidor.
const UNSAFE_EVAL = "'unsafe-eval'";

const BLOCKED_BROWSER_FEATURES = [
  "camera",
  "microphone",
  "geolocation",
  "payment",
  "usb",
  "serial",
  "bluetooth",
  "hid",
  "midi",
  "browsing-topics",
];

function buildContentSecurityPolicy({
  storageOrigin,
  isDevelopment,
}: SecurityHeadersOptions): string {
  const scriptSources = isDevelopment
    ? [SELF, UNSAFE_INLINE, UNSAFE_EVAL]
    : [SELF, UNSAFE_INLINE];
  const connectSources = storageOrigin ? [SELF, storageOrigin] : [SELF];
  const directives = [
    `default-src ${SELF}`,
    `script-src ${scriptSources.join(" ")}`,
    `style-src ${SELF} ${UNSAFE_INLINE}`,
    `img-src ${SELF} data: blob:`,
    `font-src ${SELF}`,
    `connect-src ${connectSources.join(" ")}`,
    "object-src 'none'",
    `base-uri ${SELF}`,
    `form-action ${SELF}`,
    "frame-ancestors 'none'",
  ];
  if (!isDevelopment) {
    directives.push("upgrade-insecure-requests");
  }
  return directives.join("; ");
}

export function buildSecurityHeaders(
  options: SecurityHeadersOptions,
): Record<string, string> {
  return {
    "Content-Security-Policy": buildContentSecurityPolicy(options),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "Permissions-Policy": BLOCKED_BROWSER_FEATURES.map(
      (feature) => `${feature}=()`,
    ).join(", "),
  };
}

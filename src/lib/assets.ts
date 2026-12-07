let base = import.meta.env.BASE_URL;

/** The embed script is served from the configurator host, so its images are loaded from there too. */
export function setAssetBase(url: string) {
  base = url.endsWith("/") ? url : `${url}/`;
}

export function assetUrl(path: string) {
  return `${base}${path.replace(/^\//, "")}`;
}

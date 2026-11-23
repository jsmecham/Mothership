// The documentation site on Cloudflare Workers: static assets only, with no Worker
// script and no build. `cf deploy .` publishes the repository as the asset
// directory, and .assetsignore names the part of it that is published.
//
// The object is exported as it is, without the `defineConfig` helper of `cf/config`,
// so the repository does not depend on the Cloudflare CLI.
export default {
  worker: {
    name: 'mothership',
    compatibilityDate: '2026-11-23',
    // The site's one address.
    domains: ['mothership.style'],
    workersDev: false,
    assets: {
      // Files are served by the paths they have on disk, as scripts/serve.js serves
      // them, so a page is never redirected to an address without its extension.
      htmlHandling: 'none',
      // An address with no file is answered by 404.html, with the status that says so.
      notFoundHandling: '404-page',
    },
  },
};

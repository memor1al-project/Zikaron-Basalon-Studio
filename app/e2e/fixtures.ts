import { test as base, expect } from "@playwright/test";

/** A 1x1 transparent PNG, so blocked images don't render as broken icons. */
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64"
);

/** Hosts a test is allowed to reach: the dev server and the local Firebase emulators. */
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//;

/**
 * Every spec gets a context that cannot reach the internet: YouTube, fonts, analytics and map
 * tiles are answered locally. Keeps the suite hermetic and fast, and makes sure nothing the
 * app loads from a third party is needed for these flows to work.
 */
export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.route(
      (url) => !LOCAL.test(url.href) && !/^(data|blob|about):/.test(url.href),
      (route) => {
        const request = route.request();
        if (request.resourceType() === "image") return route.fulfill({ contentType: "image/png", body: PIXEL });
        if (request.resourceType() === "stylesheet") return route.fulfill({ contentType: "text/css", body: "" });
        return route.abort("blockedbyclient");
      }
    );
    await provide(context);
  },
});

export { expect };

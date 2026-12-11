// Kept apart from live-sources.js (which needs the runtime copied by build.mjs) so the unit tests run in a clean checkout.
// The paper sites' host serves each bridge page at its lower-case, extension-less path (it answers the .html path
// with a 301 to it), so the frame asks for that path directly: one round trip less on a cold read.
export function bridgeUrl(base) {
  const u = new URL(base.replace(/\/?$/, "/"));
  return /\.netlify\.app$/.test(u.host) ? u.origin + u.pathname.toLowerCase() + "bridge/action-bridge" : u.href + "bridge/action-bridge.html";
}

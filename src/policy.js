'use strict';

// Decides what happens when a page tries to leave the site: either by opening
// a new window (popup) or by navigating the whole app somewhere else.
// Network-level ad blocking lives in main.js; this file is the popup/redirect guard.

/** Hosts that count as "the site". Subdomains are included. */
const SITE_HOSTS = ['cinejoy.pk', 'cinejoy.to'];

/** Off-site hosts the app may navigate to, e.g. a login provider. */
const TRUSTED_HOSTS = [];

function hostOf(url) {
  try {
    const parsed = new URL(url);
    return /^https?:$/.test(parsed.protocol) ? parsed.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

function matches(host, domains) {
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function isSameSite(url) {
  const host = hostOf(url);
  return host !== null && matches(host, SITE_HOSTS);
}

function isTrusted(url) {
  const host = hostOf(url);
  return host !== null && matches(host, TRUSTED_HOSTS);
}

/**
 * What to do with a window.open() / target=_blank request.
 * @param {string} url
 * @param {{ shieldOn: boolean }} context
 * @returns {'navigate' | 'external' | 'deny'}
 *   navigate: load it in the main view, external: hand to the default browser,
 *   deny: drop it silently.
 */
function popupAction(url, { shieldOn }) {
  // TODO(human): refine this policy. See the "Learn by Doing" note in the chat.
  if (isSameSite(url)) return 'navigate';
  if (hostOf(url) === null) return 'deny';
  return shieldOn ? 'deny' : 'external';
}

/** Whether the main view itself may navigate to this URL. */
function allowTopNavigation(url, { shieldOn }) {
  if (isSameSite(url) || isTrusted(url)) return true;
  return !shieldOn && hostOf(url) !== null;
}

module.exports = { SITE_HOSTS, TRUSTED_HOSTS, hostOf, isSameSite, isTrusted, popupAction, allowTopNavigation };

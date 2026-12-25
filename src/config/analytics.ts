/**
 * The site token from Cloudflare Web Analytics (public, it ships in the page). Empty until the owner creates the
 * site at deploy time (docs/deploy.md); while empty, no script tag is rendered.
 */
export const WEB_ANALYTICS_TOKEN: string = '';

/** The owner's Google Tag Manager container. */
export const GTM_ID = 'GTM-NLFDM2TV';
/** Only the real site loads it, so the preview, local runs and the tests count nothing. */
export const GTM_HOSTS = ['wrappeds.com', 'www.wrappeds.com'];

/** Google's install snippet, run only on `GTM_HOSTS`. The tag is added from script because the host is known only in the page. */
export const gtmSnippet = () =>
  `if (${JSON.stringify(GTM_HOSTS)}.indexOf(location.hostname) !== -1) {
  var tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtm.js?id=${GTM_ID}';
  document.head.appendChild(tag);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
}`;

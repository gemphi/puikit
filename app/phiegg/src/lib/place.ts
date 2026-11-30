/** Where Phiegg's places start, as every app's do (phi-kit address.ts): at its own domain's root (phiegg.com/club/<id>,
 *  the server handing every place to the app), or under its file base (/phiegg/) when the page was opened there, as on
 *  this machine or under another app's domain. Its files stay at the file base either way (media.ts). */
const FILES = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
export const PLACE = typeof location !== 'undefined' && !(location.pathname + '/').startsWith(FILES) ? '/' : FILES;

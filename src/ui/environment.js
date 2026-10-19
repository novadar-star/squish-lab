/**
 * In-app browsers (Facebook, Messenger, Instagram, TikTok…) usually block the camera.
 * Detecting them lets us say so up front instead of failing after a tap.
 */
export function inAppBrowser(ua = navigator.userAgent) {
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'Facebook';
  if (/Messenger/i.test(ua)) return 'Messenger';
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/musical_ly|TikTok|BytedanceWebview/i.test(ua)) return 'TikTok';
  if (/\bLine\//i.test(ua)) return 'LINE';
  return null;
}

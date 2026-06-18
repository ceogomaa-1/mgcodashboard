/*
 * MG&CO Smart Menu visit beacon.
 *
 * One-line install on a Smart Menu site (token read from the data-token attribute):
 *   <script src="https://www.mgcodashboard.com/smart-menu-beacon.js" data-token="CLIENT_site_visit_token"></script>
 *
 * Or, the equivalent inline form (token hardcoded) — paste into the site <head>:
 *
 *   <script>
 *   (function () {
 *     var TOKEN = "REPLACE_WITH_CLIENT_site_visit_token";
 *     var ENDPOINT = "https://www.mgcodashboard.com/api/track/visit";
 *     try {
 *       var sid = localStorage.getItem("mgco_sid");
 *       if (!sid) { sid = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("mgco_sid", sid); }
 *       var payload = JSON.stringify({ token: TOKEN, path: location.pathname, referrer: document.referrer || "", session_id: sid });
 *       if (navigator.sendBeacon) {
 *         navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: "application/json" }));
 *       } else {
 *         fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, keepalive: true });
 *       }
 *     } catch (e) {}
 *   })();
 *   </script>
 */
(function () {
  try {
    // Find this script tag to read its data-token attribute.
    var self = document.currentScript;
    if (!self) {
      var scripts = document.getElementsByTagName("script");
      for (var i = scripts.length - 1; i >= 0; i--) {
        if (scripts[i].src && scripts[i].src.indexOf("smart-menu-beacon.js") !== -1) {
          self = scripts[i];
          break;
        }
      }
    }
    var TOKEN = (self && self.getAttribute("data-token")) || "";
    if (!TOKEN) return;

    var ENDPOINT =
      (self && self.getAttribute("data-endpoint")) ||
      "https://www.mgcodashboard.com/api/track/visit";

    var sid = localStorage.getItem("mgco_sid");
    if (!sid) {
      sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem("mgco_sid", sid);
    }

    var payload = JSON.stringify({
      token: TOKEN,
      path: location.pathname,
      referrer: document.referrer || "",
      session_id: sid,
    });

    if (navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: "application/json" }));
    } else {
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      });
    }
  } catch (e) {
    /* never break the host site */
  }
})();

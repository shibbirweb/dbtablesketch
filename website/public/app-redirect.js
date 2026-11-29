// Deep links into the app on GitHub Pages (docs/plans/11-ui-architecture.md): Pages serves this
// site's 404.html for <base>/app/d/abc, since only the app's index.html exists. Any path under an
// app (<base>/app/, later <base>/next/app/ and <base>/vX.Y/app/) goes to that app's root with the
// rest of the path in ?route=, keeping the query and the hash; the app restores the path before
// its router starts (apps/web/src/app.html). On every other page this does nothing. Loaded
// without async or defer from app/layout.tsx, which passes the base path in data-base-path.
(function redirectToApp() {
  var basePath = (document.currentScript && document.currentScript.dataset.basePath) || "";
  var escapedBasePath = basePath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var appPath = new RegExp("^(" + escapedBasePath + "(?:/next|/v\\d+\\.\\d+)?/app)/(.+)$");
  var match = appPath.exec(window.location.pathname);
  if (match === null) {
    return;
  }
  var params = new URLSearchParams(window.location.search);
  params.delete("route");
  var query = params.toString();
  window.location.replace(
    match[1] +
      "/?route=" +
      encodeURIComponent(match[2]) +
      (query ? "&" + query : "") +
      window.location.hash,
  );
})();

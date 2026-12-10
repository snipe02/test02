const app = require("../src/http/handler");

module.exports = (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    const matchedPath = url.searchParams.get("__path");
    if (matchedPath !== null) {
      url.searchParams.delete("__path");
      const qs = url.searchParams.toString();
      const clean = matchedPath.replace(/^\/+/, "");
      req.url = `/api${clean ? `/${clean}` : ""}${qs ? `?${qs}` : ""}`;
    } else if (url.pathname === "/api/index" || url.pathname === "/api/index.js") {
      const qs = url.searchParams.toString();
      req.url = `/api${qs ? `?${qs}` : ""}`;
    }
  } catch (_) {}

  return app(req, res);
};

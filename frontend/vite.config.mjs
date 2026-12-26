import { defineConfig } from "vite";
export default defineConfig({
  server: { proxy: { "/api": "http://localhost:8787" } },
  plugins: [{
    name: "panelcoach-browser-routes",
    configureServer(server) {
      server.middlewares.use((req, _, next) => {
        if (req.headers.accept?.includes("text/html") && !req.url?.startsWith("/api/"))
          req.url = "/index.html";
        next();
      });
    },
  }],
});

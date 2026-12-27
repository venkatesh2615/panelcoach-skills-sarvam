import { defineConfig } from "vite";
export default defineConfig({
  server: { proxy: { "/api": "http://localhost:8787" } },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom"],
          "livekit-vendor": ["livekit-client", "@livekit/components-react"],
          "icons-vendor": ["lucide-react"],
        },
      },
    },
  },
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

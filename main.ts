import { App, staticFiles } from "fresh";

export const app = new App()
  .use(staticFiles());

// File-system routing: routes/ and islands/ are wired by the Vite plugin.
app.fsRoutes();

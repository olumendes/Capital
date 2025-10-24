import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";

export function createServer() {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Example API routes
  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

  app.get("/api/demo", handleDemo);

  // Catch-all for unimplemented routes - return helpful message
  app.all("/api/*", (_req, res) => {
    res.status(501).json({
      error: "Not Implemented",
      message: "This API endpoint is not yet implemented in development mode. Please use the production deployment with Netlify Functions."
    });
  });

  return app;
}

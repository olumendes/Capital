import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import { handleAPI } from "./routes/api";
import { handleAuth } from "./routes/auth";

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

  // Auth routes
  app.post("/api/auth/register", handleAuth);
  app.post("/api/auth/login", handleAuth);
  app.post("/api/auth/verify", handleAuth);

  // Main API router - handle all API routes
  app.use("/api", async (req, res) => {
    try {
      const env = {
        DB: process.env.DATABASE_URL ? { prepare: () => ({ bind: () => ({ run: () => ({}), all: async () => ({ results: [] }) }) }) } : undefined
      } as any;
      const response = await handleAPI(req, env);
      if (response instanceof Response) {
        const text = await response.text();
        res.status(response.status).send(text);
      } else {
        res.status(500).json({ error: "Invalid response from handler" });
      }
    } catch (error) {
      console.error("API Error:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  return app;
}

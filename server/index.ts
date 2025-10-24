import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import { handleAPI } from "./routes/api";
import { handleAuth } from "./routes/auth";

type Request = express.Request;
type Response = express.Response;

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

  // Auth routes - delegate to serverless handler
  app.post("/api/auth/register", authHandler);
  app.post("/api/auth/login", authHandler);
  app.post("/api/auth/verify", authHandler);

  // All other API routes - delegate to serverless handler
  app.use("/api", apiHandler);

  return app;
}

// Wrapper function to convert Express request/response to serverless format
async function apiHandler(req: Request, res: Response) {
  try {
    // Get the environment
    const env = getCloudflareEnv();

    // Create a fetch-compatible request
    const url = new URL(req.originalUrl, `http://${req.get("host") || "localhost"}`);
    const fetchRequest = new Request(url, {
      method: req.method,
      headers: new Headers(req.headers as Record<string, string>),
      body: req.method !== "GET" && req.method !== "HEAD" ? JSON.stringify(req.body) : undefined,
    });

    // Call the serverless handler
    const response = await handleAPI(fetchRequest, env);

    // Convert Response to Express response
    res.status(response.status);
    response.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });

    const body = await response.text();
    res.send(body);
  } catch (error) {
    console.error("API Error:", error);
    res.status(500).json({ error: "Internal server error", details: error instanceof Error ? error.message : String(error) });
  }
}

// Similar wrapper for auth
async function authHandler(req: Request, res: Response) {
  try {
    const env = getCloudflareEnv();

    const url = new URL(req.originalUrl, `http://${req.get("host") || "localhost"}`);
    const fetchRequest = new Request(url, {
      method: req.method,
      headers: new Headers(req.headers as Record<string, string>),
      body: req.method !== "GET" && req.method !== "HEAD" ? JSON.stringify(req.body) : undefined,
    });

    const response = await handleAuth(fetchRequest, env);

    res.status(response.status);
    response.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });

    const body = await response.text();
    res.send(body);
  } catch (error) {
    console.error("Auth Error:", error);
    res.status(500).json({ error: "Internal server error", details: error instanceof Error ? error.message : String(error) });
  }
}

// Helper to get Cloudflare environment in development
function getCloudflareEnv(): any {
  // In development, return a mock environment
  // In production with Netlify, this would have real values
  return {
    DB: process.env.DATABASE_URL || undefined,
    JWT_SECRET: process.env.JWT_SECRET || "dev-secret-key-change-in-production",
  };
}

import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import { handleQuote } from "./routes/quote";
import { getPierreAccounts, getPierreBalance, getPierreTransactions, getPierreBills, getPierreBillSummary, getPierreInstallments, syncPierreData, debugFilteredTransactions, getPierreExpensiveCategories } from "./routes/pierre";
import { handleImageUpload } from "./routes/upload";
import { handleGeminiChat } from "./routes/gemini";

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
  app.get("/api/quote/:type", handleQuote);

  // Pierre Finance API routes
  app.get("/api/pierre/accounts", getPierreAccounts);
  app.get("/api/pierre/balance", getPierreBalance);
  app.get("/api/pierre/transactions", getPierreTransactions);
  app.get("/api/pierre/bills", getPierreBills);
  app.get("/api/pierre/bill-summary", getPierreBillSummary);
  app.get("/api/pierre/installments", getPierreInstallments);
  app.get("/api/pierre/expensive-categories", getPierreExpensiveCategories);
  app.get("/api/pierre/sync", syncPierreData);
  app.get("/api/pierre/debug-current-month", debugFilteredTransactions);

  app.post("/api/upload-image", handleImageUpload);

  // Assistente Gemini (mesmo handler da Cloudflare Pages Function)
  app.post("/api/gemini-chat", async (req, res) => {
    const request = new Request("http://localhost/api/gemini-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body ?? {}),
    });
    const response = await handleGeminiChat(request, process.env as any);
    res.status(response.status).json(await response.json());
  });

  return app;
}

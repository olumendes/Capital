import "./global.css";

import { Toaster } from "@/components/ui/toaster";
import { createRoot } from "react-dom/client";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { FinancialProvider } from "./contexts/FinancialContext";
import { InvestmentProvider } from "./contexts/InvestmentContext";
import { GoalsProvider } from "./contexts/GoalsContext";
import { BudgetProvider } from "./contexts/BudgetContext";
import Index from "./pages/Index";
import CapitalDashboard from "./pages/CapitalDashboard";
import { AuthCallback } from "./pages/AuthCallback";
import NotFound from "./pages/NotFound";
import AuthScreen from "./components/AuthScreen";
import { Loader2, Moon, Sun } from "lucide-react";
import { ThemeProvider, useTheme } from "next-themes";

const queryClient = new QueryClient();

function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const isDark = (theme ?? resolvedTheme) === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="fixed bottom-4 right-4 z-50 sm:bottom-auto sm:top-4 inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-2 text-sm font-medium text-foreground shadow-sm backdrop-blur transition hover:bg-accent"
      aria-label={isDark ? "Ativar tema claro" : "Ativar tema escuro"}
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      <span className="hidden sm:inline">{isDark ? "Claro" : "Escuro"}</span>
    </button>
  );
}

function ProtectedRoutes() {
  const { isAuthenticated, isDemoMode, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-blue-600" />
          <p className="text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated && !isDemoMode) {
    return (
      <FinancialProvider>
        <InvestmentProvider>
          <GoalsProvider>
            <BudgetProvider>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/capital" element={<CapitalDashboard />} />
                <Route path="/auth/callback" element={<AuthCallback />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </BudgetProvider>
          </GoalsProvider>
        </InvestmentProvider>
      </FinancialProvider>
    );
  }

  return (
    <FinancialProvider>
      <InvestmentProvider>
        <GoalsProvider>
          <BudgetProvider>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/capital" element={<CapitalDashboard />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BudgetProvider>
        </GoalsProvider>
      </InvestmentProvider>
    </FinancialProvider>
  );
}

export const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <div className="min-h-screen bg-background text-foreground transition-colors">
            <ThemeToggle />
            <BrowserRouter>
              <ProtectedRoutes />
            </BrowserRouter>
          </div>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

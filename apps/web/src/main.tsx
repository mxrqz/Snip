import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import "@fontsource/saira/400.css";
import "@fontsource/saira/500.css";
import "@fontsource/saira/600.css";
import "@fontsource/saira/700.css";
import "./app/globals.css";
import { Header } from "./app/components/Header";
import { Footer } from "./app/components/Footer";
import { ThemeProvider } from "./app/components/ThemeProvider";
import { Toaster } from "@/components/ui/sonner";
import Home from "./app/page";
import Dashboard from "./app/dashboard/page";
import AnalyticsPage from "./app/analytics/[shortCode]/page";
import ProtectedLinkPage from "./app/protected/[shortCode]/page";
import NotFound from "./app/not-found";
import Login from "./pages/Login";
import Expired from "./pages/Expired";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider attribute="class" defaultTheme="dark" forcedTheme="dark" enableSystem={false}>
        <Header />

        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/analytics/:shortCode" element={<AnalyticsPage />} />
          <Route path="/protected/:shortCode" element={<ProtectedLinkPage />} />
          <Route path="/expired" element={<Expired />} />
          <Route path="*" element={<NotFound />} />
        </Routes>

        <Footer />
        <Toaster />
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);

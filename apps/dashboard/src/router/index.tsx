import React from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Layout } from "../components/Layout";
import { OverviewPage } from "../pages/OverviewPage";
import { SellersPage } from "../pages/SellersPage";
import { RegistryPage } from "../pages/RegistryPage";
import { LedgerPage } from "../pages/LedgerPage";
import { ClaimsPage } from "../pages/ClaimsPage";
import { TaskPage } from "../pages/TaskPage";
import { NotFoundPage } from "../pages/NotFoundPage";

export const AppRouter: React.FC = () => {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/sellers" element={<SellersPage />} />
          <Route path="/registry" element={<RegistryPage />} />
          <Route path="/ledger" element={<LedgerPage />} />
          <Route path="/claims" element={<ClaimsPage />} />
          <Route path="/task" element={<TaskPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
};

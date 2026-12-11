/**
 * Route map: public pages live outside `Layout`; forum tools use `Layout` + `ProtectedRoute`.
 * Add new `<Route>` entries here, then wire navigation in `Sidebar.jsx` and
 * `Layout.jsx` (`getTitle` / `getSubtitle`) so the shell stays in sync.
 */

import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout/Layout";
import ProtectedRoute from "./components/ProtectedRoute/ProtectedRoute";
import Auth from "./pages/Auth/Auth";
import Dashboard from "./pages/Dashboard/Dashboard";
import PostQuestion from "./pages/PostQuestion/PostQuestion";
import QuestionDetail from "./pages/QuestionDetail/QuestionDetail";
import Landing from "./pages/Landing/Landing";
import MyQuestions from "./components/my-questions/MyQuestions";
import RagDocuments from "./pages/RagDocuments/RagDocuments";
import AdminLayout from "./pages/Admin/AdminLayout";
import AdminOverview from "./pages/Admin/AdminOverview";
import AdminUsers from "./pages/Admin/AdminUsers";
import AdminModeration from "./pages/Admin/AdminModeration";
import AdminStuck from "./pages/Admin/AdminStuck";
import AdminKnowledgeBase from "./pages/Admin/AdminKnowledgeBase";
import AdminHealth from "./pages/Admin/AdminHealth";



function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/" element={<Landing />} />
      <Route path="/auth" element={<Auth />} />

      {/* Protected routes with Layout */}
      <Route element={<Layout />}>
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/questions/ask"
          element={
            <ProtectedRoute>
              <PostQuestion />
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-questions"
          element={
            <ProtectedRoute>
              <MyQuestions />
            </ProtectedRoute>
          }
        />
        <Route
          path="/questions/:questionHash"
          element={
            <ProtectedRoute>
              <QuestionDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/rag-documents"
          element={
            <ProtectedRoute>
              <RagDocuments />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Admin console: logged in (ProtectedRoute) + admin (AdminLayout asks the
          server, which also checks every admin request). Has its own sidebar. */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminOverview />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="moderation" element={<AdminModeration />} />
        <Route path="stuck" element={<AdminStuck />} />
        <Route path="knowledge-base" element={<AdminKnowledgeBase />} />
        <Route path="health" element={<AdminHealth />} />
      </Route>

      {/* Catch-all redirect */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;

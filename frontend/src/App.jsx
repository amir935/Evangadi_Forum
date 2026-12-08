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
import ResetPassword from "./pages/Auth/ResetPassword";
import Dashboard from "./pages/Dashboard/Dashboard";
import PostQuestion from "./pages/PostQuestion/PostQuestion";
import QuestionDetail from "./pages/QuestionDetail/QuestionDetail";
import Landing from "./pages/Landing/Landing";
import MyQuestions from "./components/my-questions/MyQuestions";
import RagDocuments from "./pages/RagDocuments/RagDocuments";



function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/" element={<Landing />} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/reset-password" element={<ResetPassword />} />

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

      {/* Catch-all redirect */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;

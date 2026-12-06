import React from "react";
import { BrowserRouter, Route, Routes, Navigate } from "react-router";
import { AppWrapper } from "components/AppWrapper/AppWrapper";
import { Home } from "components/Home/Home";
import { BlogPost } from "components/BlogPost/BlogPost";
import { ScrollToTop } from "components/ScrollToTop/ScrollToTop";
import { MapPosterPage } from "components/StockholmMap/MapPoster";
import { NotFoundPage, SiteShell } from "components/Site/SiteShell";
import { ResumePage } from "components/Site/ResumePage";
import { ProjectsPage } from "components/Site/ProjectsPage";
import { ProjectDetailPage } from "components/Site/ProjectDetailPage";
import { ContactPage } from "components/Site/ContactPage";

// The isometric Stockholm career map on its own page, with all its controls. Lazy so three.js
// stays out of the main bundle; its blurred poster stands in meanwhile.
const StockholmMap = React.lazy(
  () => import("components/StockholmMap/StockholmMap")
);

/*
 * The new site (resume, projects, contact) shares one layout with the map, mounted once. The old
 * blog stays reachable under /blog with its old layout, out of the new nav.
 */
export const Router = (): React.JSX.Element => {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route
          path="/lab/stockholm"
          element={
            <React.Suspense fallback={<MapPosterPage />}>
              <StockholmMap />
            </React.Suspense>
          }
        />
        <Route
          path="/blog"
          element={
            <AppWrapper>
              <Home />
            </AppWrapper>
          }
        />
        <Route
          path="/blog/:blogSlug/*"
          element={
            <AppWrapper>
              <BlogPost />
            </AppWrapper>
          }
        />
        <Route path="/resume" element={<Navigate to="/" replace />} />
        <Route element={<SiteShell />}>
          <Route index element={<ResumePage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:slug" element={<ProjectDetailPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

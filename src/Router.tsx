import React from "react";
import { BrowserRouter, Route, Routes, Navigate } from "react-router";
import { AppWrapper } from "components/AppWrapper/AppWrapper";
import { Home } from "components/Home/Home";
import { BlogPost } from "components/BlogPost/BlogPost";
import { Projects } from "components/Projects/Projects";
import { Resume } from "components/Resume/Resume";
import { Contact } from "components/Contact/Contact";
import { ErrorMessage } from "components/ErrorMessage/ErrorMessage";
import { ScrollToTop } from "components/ScrollToTop/ScrollToTop";
import { MapPosterPage } from "components/StockholmMap/MapPoster";

// Work in progress: the isometric Stockholm career map. Lazy so three.js stays out of the main bundle;
// its blurred poster stands in meanwhile (and starts the map data download).
const StockholmMap = React.lazy(
  () => import("components/StockholmMap/StockholmMap")
);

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
          path="*"
          element={
            <AppWrapper>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/blog" element={<Navigate to="/" replace />} />
                <Route path="/blog/:blogSlug/*" element={<BlogPost />} />
                <Route path="/projects" element={<Projects />} />
                <Route path="/resume" element={<Resume />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="*" element={<ErrorMessage code={404} />} />
              </Routes>
            </AppWrapper>
          }
        />
      </Routes>
    </BrowserRouter>
  );
};

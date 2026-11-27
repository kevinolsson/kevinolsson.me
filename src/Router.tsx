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

export const Router = (): React.JSX.Element => {
  return (
    <BrowserRouter>
      <ScrollToTop />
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
    </BrowserRouter>
  );
};

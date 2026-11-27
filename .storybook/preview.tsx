import React from "react";
import type { Preview } from "@storybook/react-vite";
import { BrowserRouter } from "react-router";
import "../src/index.css";

const preview: Preview = {
  // A Docs page for every component, like the Docs tab in Storybook 6.
  tags: ["autodocs"],
  // Every story gets a router, so "smart" components that read the URL work too.
  decorators: [
    Story => (
      <BrowserRouter>
        <Story />
      </BrowserRouter>
    )
  ],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/
      }
    }
  }
};

export default preview;

import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { Projects } from "./Projects";

export default {
  title: "Content/Projects",
  component: Projects
} as Meta<typeof Projects>;

const Template: StoryFn<typeof Projects> = () => <Projects />;

export const Default = Template.bind({});

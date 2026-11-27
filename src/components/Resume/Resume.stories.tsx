import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { Resume } from "./Resume";

export default {
  title: "Content/Resume",
  component: Resume
} as Meta<typeof Resume>;

const Template: StoryFn<typeof Resume> = () => <Resume />;

export const Default = Template.bind({});

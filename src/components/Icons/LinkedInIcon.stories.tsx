import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import LinkedInIcon from "./LinkedInIcon";

export default {
  title: "Icons/LinkedIn",
  component: LinkedInIcon
} as Meta<typeof LinkedInIcon>;

const Template: StoryFn<typeof LinkedInIcon> = args => (
  <LinkedInIcon {...args} />
);

export const Default = Template.bind({});
Default.args = {};

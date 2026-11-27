import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import StorybookIcon from "./StorybookIcon";

export default {
  title: "Icons/Storybook",
  component: StorybookIcon
} as Meta<typeof StorybookIcon>;

const Template: StoryFn<typeof StorybookIcon> = args => (
  <StorybookIcon {...args} />
);

export const Default = Template.bind({});
Default.args = {};

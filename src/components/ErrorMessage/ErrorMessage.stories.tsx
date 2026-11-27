import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { ErrorMessage } from "./ErrorMessage";

export default {
  title: "Components/ErrorMessage",
  component: ErrorMessage
} as Meta<typeof ErrorMessage>;

const Template: StoryFn<typeof ErrorMessage> = args => (
  <ErrorMessage {...args} />
);

export const Default = Template.bind({});
Default.args = {
  code: 404
};

import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { Button } from "./Button";

export default {
  title: "Components/Button",
  component: Button
} as Meta<typeof Button>;

const Template: StoryFn<typeof Button> = args => <Button {...args} />;

export const Default = Template.bind({});
Default.args = {
  children: "Button"
};

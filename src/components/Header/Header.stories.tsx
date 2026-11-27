import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { Header } from "./Header";

export default {
  title: "Components/Header",
  component: Header
} as Meta<typeof Header>;

const Template: StoryFn<typeof Header> = args => <Header {...args} />;

export const Default = Template.bind({});
Default.args = {
  ContextAwareTitleProps: {
    prominent: false
  }
};

export const Prominent = Template.bind({});
Prominent.args = {
  ContextAwareTitleProps: {
    prominent: true
  }
};

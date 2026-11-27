import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { ContextAwareTitle } from "./ContextAwareTitle";

export default {
  title: "Components/Title",
  component: ContextAwareTitle
} as Meta<typeof ContextAwareTitle>;

const Template: StoryFn<typeof ContextAwareTitle> = args => (
  <ContextAwareTitle {...args} />
);

export const Default = Template.bind({});
Default.args = {
  prominent: false
};

export const Prominent = Template.bind({});
Prominent.args = {
  prominent: true
};

import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { ContextAwareNavigation } from "./ContextAwareNavigation";

export default {
  title: "Components/Navigation",
  component: ContextAwareNavigation
} as Meta<typeof ContextAwareNavigation>;

const Template: StoryFn<typeof ContextAwareNavigation> = () => (
  <ContextAwareNavigation view="desktop" handleClickCallback={() => null} />
);

export const Default = Template.bind({});

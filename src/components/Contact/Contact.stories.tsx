import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { Contact } from "./Contact";

export default {
  title: "Content/Contact",
  component: Contact
} as Meta<typeof Contact>;

const Template: StoryFn<typeof Contact> = () => <Contact />;

export const Default = Template.bind({});

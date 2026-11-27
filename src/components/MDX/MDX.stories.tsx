import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { data } from "mdx/";
import { MDX } from "./MDX";

export default {
  title: "Components/MDX",
  component: MDX
} as Meta<typeof MDX>;

const Template: StoryFn<typeof MDX> = args => <MDX {...args} />;

export const Post0 = Template.bind({});
Post0.storyName = data[0].filename;
Post0.args = {
  filename: "2021-10-24-rebuilt-blog-typescript-mdx-storybook"
};

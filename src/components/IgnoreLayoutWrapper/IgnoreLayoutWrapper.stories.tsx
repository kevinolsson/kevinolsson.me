import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { IgnoreLayoutWrapper } from "./IgnoreLayoutWrapper";

export default {
  title: "Components/IgnoreLayoutWrapper",
  component: IgnoreLayoutWrapper
} as Meta<typeof IgnoreLayoutWrapper>;

const Template: StoryFn<typeof IgnoreLayoutWrapper> = args => (
  <IgnoreLayoutWrapper {...args} />
);

export const Default = Template.bind({});
Default.args = {
  children: (
    <div className="type-body1 text-foreground">
      <h1 className="m-0 type-h1 text-foreground">IgnoreLayoutWrapper</h1>
      <p>
        Remember when I said that sometimes I like to ignore the wrapper. Yeah,
        I achieve that with this component right here.
      </p>
    </div>
  )
};

import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { Layout } from "./Layout";

export default {
  title: "Components/Layout",
  component: Layout
} as Meta<typeof Layout>;

const Template: StoryFn<typeof Layout> = args => <Layout {...args} />;

export const Default = Template.bind({});
Default.args = {
  children: (
    <div className="type-body1 text-foreground">
      <h1 className="m-0 type-h1 text-foreground">Layout</h1>
      <p>
        This component wraps all child elements into a centered 1-column layout.
        It is designed with multiple devices in mind and exists so that{" "}
        <span style={{ fontStyle: "italic" }}>most</span> components wrapped in
        it adheres to a consistent width. I say most because sometimes I like
        ignoring this wrapper.
      </p>
      <p>
        It also takes care of all the necessary paddings and margins between its
        contents and the actual browser viewport.
      </p>
    </div>
  )
};

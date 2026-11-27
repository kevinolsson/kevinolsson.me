import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { AppWrapper, IAppWrapper } from "./AppWrapper";

export default {
  title: "Components/AppWrapper",
  component: AppWrapper
} as Meta;

const Template: StoryFn<IAppWrapper> = args => <AppWrapper {...args} />;

export const Default = Template.bind({});
Default.args = {
  children: (
    <div style={{ maxWidth: "65ch" }}>
      <p className="m-0 type-body1 text-foreground">
        This component just adds together the Header, Layout, and
        MobileNavigation with whatever content we throw in the children prop.
      </p>
    </div>
  )
};

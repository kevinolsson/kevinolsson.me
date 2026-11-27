import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { MobileNavigation } from "./MobileNavigation";

export default {
  title: "Components/MobileNavigation",
  component: MobileNavigation
} as Meta<typeof MobileNavigation>;

const Template: StoryFn<typeof MobileNavigation> = args => (
  <div style={{ height: "3000px" }}>
    <div className="type-body1 text-foreground">
      <p style={{ maxWidth: "40ch" }}>
        This component is normally only visible on mobile and is designed for
        mobile consumption, hence it looks funny when viewing it on desktop
        mode.
      </p>
      <p style={{ maxWidth: "40ch" }}>
        It's like that because I'm just reusing the Navigation component for
        both desktop and mobile mode. Try viewing it on mobile to get a better
        feel of how it works.
      </p>
    </div>
    <MobileNavigation {...args} />
  </div>
);

export const Default = Template.bind({});
Default.args = {
  forceMobileView: true
};

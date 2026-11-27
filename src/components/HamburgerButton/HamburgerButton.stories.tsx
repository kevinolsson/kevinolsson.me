import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { ContextAwareHamburgerButton } from "./ContextAwareHamburgerButton";

export default {
  title: "Components/HamburgerButton",
  component: ContextAwareHamburgerButton
} as Meta<typeof ContextAwareHamburgerButton>;

const Template: StoryFn<typeof ContextAwareHamburgerButton> = () => {
  const [visible, setVisible] = React.useState(false);

  const toggleVisible = () => {
    setVisible(!visible);
  };

  return (
    <div style={{ height: "3000px" }}>
      <div className="type-body1 text-foreground">
        <p style={{ maxWidth: "40ch" }}>
          You can find the <strong>HamburgerButton</strong> on the lower right
          hand side.
        </p>
        <p style={{ maxWidth: "40ch" }}>
          Component is normally only visible on mobile and is designed for
          mobile consumption, hence no cursor when hovering over with a mouse.
          Passing <strong>forceMobileView</strong> as true allows me to render
          this component even on desktop.
        </p>
        <p style={{ maxWidth: "40ch" }}>
          Feel free to scroll to see the component in action!
        </p>
      </div>
      <ContextAwareHamburgerButton
        forceMobileView
        active={visible}
        handleClickCallback={toggleVisible}
      />
    </div>
  );
};

export const Default = Template.bind({});
Default.args = {};

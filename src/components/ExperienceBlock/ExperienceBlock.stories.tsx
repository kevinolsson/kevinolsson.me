import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { ExperienceBlock } from "./ExperienceBlock";

export default {
  title: "Components/ExperienceBlock",
  component: ExperienceBlock
} as Meta<typeof ExperienceBlock>;

const Template: StoryFn<typeof ExperienceBlock> = args => (
  <ExperienceBlock {...args} />
);

export const Default = Template.bind({});
Default.args = {
  avatar: `/images/pamind.jpg`,
  company: "Påmind AB",
  position: "Front-end developer",
  details: ["Stockhom, Sweden", "May 2019 - August 2021"],
  children: (
    <ul>
      <li>
        Developed Påmind's front-end web apps using React, Redux, and Redux
        Saga.
      </li>
      <li>Wrote tests using Jest and Enzyme</li>
      <li>
        Designed, documented, and maintained Påmind's design system which was
        built on top of Material UI.
      </li>
      <li>Crafted UI components using Storybook.js</li>
    </ul>
  )
};

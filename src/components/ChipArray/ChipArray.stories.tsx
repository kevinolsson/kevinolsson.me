import React from "react";
import type { Meta, StoryFn } from "@storybook/react-vite";
import { ChipArray } from "./ChipArray";
import {
  EmojiPeopleIcon,
  FastfoodIcon,
  FavoriteBorderIcon
} from "../Icons/MaterialIcons";

export default {
  title: "Components/ChipArray",
  component: ChipArray
} as Meta<typeof ChipArray>;

const Template: StoryFn<typeof ChipArray> = args => <ChipArray {...args} />;

export const Default = Template.bind({});
Default.args = {
  label: ["Hello World", "Chip", "Pugs"]
};

export const WithIcons = Template.bind({});
WithIcons.args = {
  label: [
    ["Hello World", <EmojiPeopleIcon />],
    ["Chips", <FastfoodIcon />],
    ["Pugs", <FavoriteBorderIcon />]
  ]
};

import React from "react";
import { FavoriteBorderIcon } from "../Icons/MaterialIcons";
import { ChipArray } from "../ChipArray/ChipArray";

const Heading = ({ children }: { children: React.ReactNode }) => (
  <div className="mt-0 mb-4 type-body1 text-foreground">{children}</div>
);

export const ResumeOther = (): React.JSX.Element => (
  <div className="mb-16">
    <h4 className="mt-0 mb-8 type-h4 text-foreground">Skills and Interests</h4>
    <div className="mb-8">
      <Heading>
        <div className="block font-bold">AI:</div>
      </Heading>
      <ChipArray
        label={[
          "Claude",
          "Claude Code",
          "AI Agents",
          "Agentic Design & Development Workflows",
          "AI-assisted Figma"
        ]}
      />
    </div>
    <div className="mb-8">
      <Heading>
        <div className="block font-bold">Technical:</div>
      </Heading>
      <ChipArray
        label={[
          ["TypeScript", <FavoriteBorderIcon />],
          ["React", <FavoriteBorderIcon />],
          "Next.js",
          ["CSS", <FavoriteBorderIcon />],
          "Tailwind CSS",
          "Node.js",
          "PostgreSQL",
          ["Storybook.js", <FavoriteBorderIcon />],
          "React Testing Library",
          "Git",
          "Redux",
          "JavaScript (ES6)",
          "Webpack",
          "MaterialUI",
          "HTML",
          "Jest",
          "Enzyme",
          "i18n",
          ["Sass", <FavoriteBorderIcon />],
          "JSS",
          "Design Systems",
          "Netlify CMS",
          "SQL",
          "Agile Methodology",
          "JIRA",
          "PHP",
          "WordPress",
          "Advanced Custom Fields"
        ]}
      />
    </div>
    <div className="mb-8">
      <Heading>
        <div className="block font-bold">Design:</div>
      </Heading>
      <ChipArray
        label={[
          "Product Design",
          ["User Experience (UX)", <FavoriteBorderIcon />],
          "Motion Design",
          "GSAP",
          "Motion",
          "React Spring",
          "Lottie",
          "Brand",
          "Prototyping",
          "Design Tokens",
          "Accessibility (WCAG)",
          ["Figma", <FavoriteBorderIcon />],
          "User Interface (UI)",
          ["Sketch", <FavoriteBorderIcon />],
          "Design Systems",
          "Abstract",
          "Proto.io",
          "Marvel",
          "inVision",
          "Zeplin",
          "UX Research",
          ["Typography", <FavoriteBorderIcon />]
        ]}
      />
    </div>
    <div className="mb-8">
      <Heading>
        <div className="block font-bold">Language:</div>
        (Spoken natively)
      </Heading>
      <ChipArray label={["English", "Swedish", "Tagalog"]} />
    </div>
    <div className="mb-8">
      <Heading>
        <div className="block font-bold">Interests:</div>
      </Heading>
      <ChipArray
        label={[
          "Programming",
          "Designing",
          "Building things",
          ["Eating", <FavoriteBorderIcon />],
          "Cooking",
          "Baking",
          "Travelling",
          ["Meeting new people", <FavoriteBorderIcon />],
          "Playing video games",
          "F1 Motosport",
          "Esports",
          "Climbing"
        ]}
      />
    </div>
  </div>
);

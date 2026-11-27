import React from "react";
import { ExperienceBlock } from "../ExperienceBlock/ExperienceBlock";
import { TextLink } from "../TextLink/TextLink";

export const ResumeSideProjects = (): React.JSX.Element => (
  <div className="mt-16">
    <h4 className="mt-0 mb-8 type-h4 text-foreground">Side projects</h4>
    <ExperienceBlock
      avatar="/images/clvr.png"
      company="CLVR Benefits"
      position={
        <TextLink href="https://clvrbenefits.com" target="_blank">
          clvrbenefits.com
        </TextLink>
      }
    >
      <ul>
        <li>
          Led design and built all of CLVR’s software end to end, from brand,
          research and wireframes to full-stack code and CI/CD, now used by
          1,000+ active users.
        </li>
        <li>
          Built a 130+ component library with 700+ design tokens, with Storybook
          docs and tests that enforce it in code.
        </li>
        <li>
          Designed and shipped a real-time, multiplayer onboarding flow with
          live presence for a holding company with 60 subsidiaries, working
          closely with the customer to turn a painful process into a simple one.
        </li>
        <li>
          Shipped iOS and Android apps from one React codebase with Capacitor,
          with native-like transitions.
        </li>
        <li>
          Run design and code with a fully agentic AI workflow, so a one-person
          team ships like a full product team.
        </li>
      </ul>
    </ExperienceBlock>
  </div>
);

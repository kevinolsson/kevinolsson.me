import React from "react";
import { ExperienceBlock } from "../ExperienceBlock/ExperienceBlock";

export const ResumeExperience = (): React.JSX.Element => (
  <div>
    <h4 className="mt-0 mb-8 type-h4 text-foreground">Experience</h4>
    <ExperienceBlock
      avatar="/images/ubiquiti.svg"
      company="Ubiquiti"
      position="Design Systems Engineer"
      details={["Stockholm, Sweden", "July 2025 - present"]}
    >
      <ul>
        <li>
          Own the React component library behind every UniFi app, from Network
          and Protect to Talk and Drive, shaping the experience for customers
          running millions of devices worldwide.
        </li>
        <li>
          Designed and built the timeline component now in every UniFi app,
          replacing all legacy versions and powering marquee 2026 features like
          Time Machine and Protect Playback. The CEO’s favorite component of
          2026.
        </li>
        <li>
          Rebuilt UniFi’s data tables with virtualization in one weekend after
          presales hit a wall, making millions of client rows smooth and landing
          Brazil’s largest school system as an enterprise customer.
        </li>
        <li>
          Built internal AI tooling that audits design consistency, generates
          Figma components and links them to code, cutting UI audits from weeks
          to hours.
        </li>
        <li>
          Cut request-to-release time to a week at most, with tested fixes ready
          for review in under 6 hours.
        </li>
        <li>
          Set the standard for design and brand consistency across UniFi,
          driving near-full library adoption across hundreds of engineers, and
          helped shape a fast, Slack-first workflow without tickets or meetings.
        </li>
        <li>
          Partner daily with designers in the US, Latvia, and Taiwan to turn
          designs into production-ready components.
        </li>
      </ul>
    </ExperienceBlock>

    <ExperienceBlock
      avatar="/images/handelsbanken.jpg"
      company="Svenska Handelsbanken AB"
      position="Tech Lead"
      details={[
        "Stockholm, Sweden",
        "June 2023 - July 2025",
        "Front-end Developer, August 2021 - June 2023"
      ]}
    >
      <ul>
        <li>
          Rebuilt a scattered UI library into one documented design system for
          20+ teams, owning brand consistency.
        </li>
        <li>
          Led a cross-functional team of 15 designers and developers, and
          mentored junior developers.
        </li>
        <li>
          Defined the CSS architecture and standards for 200+ developers, with
          the final say on all CSS in the bank.
        </li>
        <li>
          Led the team that made the bank’s entire web app WCAG-compliant under
          the European Accessibility Act.
        </li>
        <li>
          Maintained Handelsbanken's design system, called Handelsbanken Design
          System (HDS).
        </li>
        <li>
          Crafted and documented UI components with a heavy focus on
          accessibility.
        </li>
        <li>
          Developed new features for Handelsbanken's web app using TypeScript.
        </li>
        <li>
          A bunch of other cool stuff. Learned new things day by day!{" "}
          <span role="img" aria-label="emojis to show appreciation">
            💯🙌🏻
          </span>
        </li>
      </ul>
    </ExperienceBlock>

    <ExperienceBlock
      avatar="/images/pamind.jpg"
      company="Påmind AB"
      position="Front-end Developer"
      details={["Stockholm, Sweden", "May 2019 - August 2021"]}
    >
      <ul>
        <li>
          Rebuilt the customer web app in React and set up its design system
          with designers, using Storybook to speed up building and testing.
        </li>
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
    </ExperienceBlock>

    <ExperienceBlock
      avatar="/images/comeon.jpg"
      company={"ComeOn!\nStockholm AB"}
      position="UX Designer & Front-end Developer"
      details={["Stockholm, Sweden", "March 2017 - May 2019"]}
    >
      <ul>
        <li>
          Owned marketing pages for 20 white-label brands, making each campaign
          feel unique, not templated, and led the team that rebuilt and ran the
          promotions platform.
        </li>
        <li>
          Designed and developed prototypes through either code (HTML, Sass, JS)
          or design tools (Proto.io, Principle, Sketch).{" "}
        </li>
        <li>
          Assigned as the key product owner of ComeOn’s promotions platform
          which involved: collaborating with brand teams to determine
          requirements, creating roadmaps to cover short and long term plans for
          platform, developing new while maintaining legacy promotions,
          coordinating with external agencies to get work done for said
          platform, and introducing new workflows which eventually led to
          leading a now dedicated in-house team for said platform.
        </li>
        <li>
          Worked extensively with Wordpress and Advanced Custom Fields for
          developing the back-end of ComeOn's online promotions platform.
        </li>
      </ul>
    </ExperienceBlock>
    <ExperienceBlock
      avatar="/images/kirigami.jpg"
      company={"Kirigami\nDesign Company"}
      position="Lead Designer &amp; Co-founder"
      details={["Manila, Philippines", "August 2015 - March 2017"]}
    >
      <ul>
        <li>
          Co-founded Kirigami to introduce world class designs and product
          development to the Filipino Community.
        </li>
        <li>
          Built and maintained strong local and international client
          relationships.
        </li>
        <li>Interpreted and negotiated requirements with stakeholders.</li>
        <li>
          Oversaw the entire design process (which included but was not limited
          to: research, wireframe, prototype, and high-fidelity design.)
          Developed interface portions of projects. Communicated and presented
          progress to stakeholders and managed their expectations towards
          projects.
        </li>
      </ul>
    </ExperienceBlock>
    <ExperienceBlock
      avatar="/images/pandora.jpg"
      company="Pandora Security Labs"
      position="Designer &amp; Developer Intern"
      details={["Ortigas, Philippines", " March 2014 – June 2014"]}
    >
      <ul>
        <li>
          Designed and developed websites using either Magento or Wordpress as a
          CMS.
        </li>
        <li>Supported management in daily operating tasks.</li>
      </ul>
    </ExperienceBlock>
  </div>
);

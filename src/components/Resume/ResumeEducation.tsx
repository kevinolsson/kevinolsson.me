import React from "react";
import { Avatar } from "../Avatar/Avatar";
import { TextLink } from "../TextLink/TextLink";

export const ResumeEducation = (): React.JSX.Element => (
  <div className="mb-16">
    <h4 className="mt-0 mb-8 type-h4 text-foreground">Education</h4>
    <div className="grid grid-cols-[auto_1fr] gap-4">
      <Avatar
        className="size-12 md:size-20"
        alt="De La Salle University"
        src="/images/dlsu.jpg"
      />
      <div className="type-body1 text-foreground">
        <div className="mb-4">
          {/* Big serif heading on mobile, bold body text next to the avatar on desktop */}
          <h2 className="mt-0 -mb-1 w-[90%] type-h2 text-foreground md:font-sans md:text-md">
            De La Salle University
          </h2>
          Manila, Philippines
        </div>
        <p className="mb-4">
          BS Computer Science. Majored in Network Engineering 2015
        </p>
        <p className="mb-4">
          <strong>Awards:</strong> Most outstanding thesis:{" "}
          <TextLink href="https://github.com/mixxorz/potator">
            A Tor-based distributed VPN network system (Potator)
          </TextLink>
        </p>
      </div>
    </div>
  </div>
);

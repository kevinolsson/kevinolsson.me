import React from "react";
import settings from "data/settings.json";
import { TextLink } from "../TextLink/TextLink";

export const ResumeIntroduction = (): React.JSX.Element => {
  const { linkedIn } = settings.socialMedia || {};
  return (
    <div>
      <p className="m-0 type-body1 text-foreground">
        I am Front-end developer who is passionate about UX Design.{" "}
        <strong>I love building user interfaces.</strong> Everything here is
        more or less what exists on my{" "}
        <TextLink href={linkedIn} target="_blank">
          LinkedIn
        </TextLink>{" "}
        profile. Born in Manila 🇵🇭, now sitting in Stockholm 🇸🇪
      </p>
    </div>
  );
};

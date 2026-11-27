import React from "react";
import settings from "data/settings.json";
import { Meta } from "../Meta/Meta";
import { TextLink } from "../TextLink/TextLink";

const bold = "font-bold text-foreground";

export const Contact = (): React.JSX.Element => {
  const { linkedIn } = settings.socialMedia || {};

  return (
    <React.Fragment>
      <Meta title={"Contact"} />
      <h1 className="mt-0 mb-8 type-h1 text-foreground">
        Say <TextLink href="mailto:hi@kevinolsson.com"> hej, kamusta!</TextLink>
      </h1>
      <div className="max-w-[640px]">
        <h5 className="mt-0 mb-8 type-h5 text-foreground">
          You can get in touch with me at{" "}
          <TextLink className={bold} href="mailto:hi@kevinolsson.com">
            hi@kevinolsson.com
          </TextLink>
          . You can also reach out to me on{" "}
          <TextLink className={bold} href={linkedIn}>
            LinkedIn
          </TextLink>
          .
        </h5>
        <p className="mt-0 mb-4 type-body1 text-foreground">
          I am currently employed full time at{" "}
          <TextLink href="https://ui.com/">Ubiquiti</TextLink> as a Design
          Systems Engineer. However, don’t let that stop you from reaching out!
          I love building things so I am always open for a chat!
        </p>
      </div>
    </React.Fragment>
  );
};

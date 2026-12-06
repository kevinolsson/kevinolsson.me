import React from "react";
import { Meta } from "../Meta/Meta";
import { TextLink } from "../TextLink/TextLink";
import { contact, type Inline } from "data/site";
import { useMapScene } from "./siteMap";

const Line = ({ parts }: { parts: Inline[] }): React.JSX.Element => (
  <React.Fragment>
    {parts.map((p, i) =>
      typeof p === "string" ? (
        <React.Fragment key={i}>{p}</React.Fragment>
      ) : (
        <TextLink
          key={i}
          href={p.href}
          className={p.bold ? "font-bold text-foreground" : undefined}
        >
          {p.text}
        </TextLink>
      )
    )}
  </React.Fragment>
);

/**
 * The original site's Contact page, word for word and in the same order, inside the new layout
 * and with the site's heading style. The map rests on Ubiquiti, where Kevin works now.
 */
export const ContactPage = (): React.JSX.Element => {
  useMapScene("ubiquiti");
  return (
    // a little above the middle of the window under the nav, like the resume's intro (where it
    // fits; on a small phone it starts at the top)
    <div className="box-border flex site-screen flex-col justify-center pt-10 site-lift">
      <Meta title={contact.title} />
      <h1 className="mt-0 mb-8 site-h1 text-foreground">
        <Line parts={contact.heading} />
      </h1>
      <div className="max-w-[640px]">
        <p className="mt-0 mb-8 site-sub text-foreground">
          <Line parts={contact.lead} />
        </p>
        <p className="mt-0 mb-4 type-body1 text-foreground">
          <Line parts={contact.note} />
        </p>
      </div>
    </div>
  );
};

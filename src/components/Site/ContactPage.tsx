import React from "react";
import { Meta } from "../Meta/Meta";
import { contact } from "data/site";
import { useMapScene } from "./siteMap";

const row =
  "flex min-h-16 items-center gap-4 rounded-[10px] border border-border px-4 py-2";
const label = "w-20 shrink-0 type-body2 text-foreground/70";

/** Links only: email (with Copy) and LinkedIn. The map rests on Ubiquiti, where Kevin works now. */
export const ContactPage = (): React.JSX.Element => {
  useMapScene("ubiquiti");
  const [copied, setCopied] = React.useState(false);
  const copy = () => {
    navigator.clipboard
      ?.writeText(contact.email)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  };

  return (
    <React.Fragment>
      <Meta title={contact.title} />
      <h1 className="mt-10 mb-10 type-h1 text-foreground">{contact.heading}</h1>
      <div className="flex max-w-[620px] flex-col gap-3">
        <div className={row}>
          <span className={label}>{contact.emailLabel}</span>
          <a
            href={`mailto:${contact.email}`}
            className="grow type-body1 font-bold text-foreground no-underline hover:text-menu-active"
          >
            {contact.email}
          </a>
          <button
            type="button"
            onClick={copy}
            className="h-10 cursor-pointer rounded-lg border border-border bg-background px-3.5 type-body2 text-foreground hover:border-foreground"
          >
            <span aria-live="polite">
              {copied ? contact.copied : contact.copy}
            </span>
          </button>
        </div>
        <div className={row}>
          <span className={label}>{contact.linkedInLabel}</span>
          <a
            href={contact.linkedIn}
            target="_blank"
            rel="noopener noreferrer"
            className="grow type-body1 font-bold text-foreground no-underline hover:text-menu-active"
          >
            {contact.linkedInText}
          </a>
        </div>
        <p className="m-0 type-body2 text-foreground/70">{contact.location}</p>
      </div>
    </React.Fragment>
  );
};

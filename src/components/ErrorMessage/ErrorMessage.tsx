import React from "react";
import { Meta } from "../Meta/Meta";
import { Button } from "../Button/Button";
import { ArrowBackIcon } from "../Icons/MaterialIcons";

interface IErrorMessage {
  code: number;
  // the heading's look (the new site passes its own heading style)
  headingClassName?: string;
}

export const ErrorMessage = ({
  code,
  headingClassName = "type-h1"
}: IErrorMessage): React.JSX.Element => (
  <React.Fragment>
    <Meta title={`Oops! - error ${code || "🤷‍♂️"}`} noindex />
    <Button to="/" startIcon={<ArrowBackIcon />}>
      Take me home
    </Button>
    <h1 className={`mt-0 mb-8 ${headingClassName} text-foreground`}>
      {`Oops! - error ${code || "🤷‍♂️"}`}
    </h1>
    <div className="max-w-[640px]">
      <p className="mt-0 mb-4 type-body1 text-foreground">
        Hi! You have arrived at a page which I wasn't really planning on showing
        anyone. Hehe. If you feel passionate that something should be here, do
        reach out!
      </p>
    </div>
  </React.Fragment>
);

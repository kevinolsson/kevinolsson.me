import React from "react";
import { Avatar } from "../Avatar/Avatar";

interface IExperienceBlock {
  children: React.ReactNode;
  avatar?: string;
  company: string;
  position: React.ReactNode;
  details?: Array<string>;
}

export const ExperienceBlock = ({
  avatar,
  company,
  position,
  details = [],
  children
}: IExperienceBlock): React.JSX.Element => (
  <div className="mb-8 grid grid-cols-[auto_1fr] gap-4">
    <Avatar
      src={avatar}
      alt={company}
      className="size-12 [transform:translateY(12px)] md:size-20"
    />
    <div className="max-w-[540px] whitespace-pre-line 2xl:max-w-none [&_li]:mb-0">
      <div className="max-w-[90%]">
        <h2 className="m-0 type-h2 text-foreground">{company}</h2>
      </div>
      <div className="type-body1 text-foreground">
        <div className="-mb-1 font-bold">{position}</div>
      </div>
      {!!details.length && (
        <div className="mt-0 mb-4 type-body1 text-foreground">
          {details.map((detail, index) => (
            <div key={index} className="-mb-1 block">
              {detail}
            </div>
          ))}
        </div>
      )}
      {children && <div className="type-body1 text-foreground">{children}</div>}
    </div>
  </div>
);

import React from "react";
import { cn } from "util/cn";

interface IChipArray {
  label: Array<string | [string, React.JSX.Element]>;
  [x: string]: any;
}

export const ChipArray = ({ label }: IChipArray): React.JSX.Element => (
  <div className="flex flex-wrap justify-start">
    {label.map((l, index) => {
      const isArray = Array.isArray(l);
      const text = isArray ? l[0] : l;
      const icon = isArray ? l[1] : undefined;
      return (
        <div
          key={index}
          className="mr-2 mb-2 box-border inline-flex h-8 cursor-default items-center justify-center rounded-[4px] border border-border bg-transparent p-1 align-middle type-body2 whitespace-nowrap text-foreground no-underline outline-0"
        >
          {icon &&
            React.cloneElement(
              icon as React.ReactElement<{ className?: string }>,
              {
                className: cn(
                  "-mr-1.5 ml-1 size-4 fill-primary text-[#616161]",
                  (icon.props as { className?: string }).className
                )
              }
            )}
          <span className="overflow-hidden px-3 text-ellipsis whitespace-nowrap">
            {text}
          </span>
        </div>
      );
    })}
  </div>
);

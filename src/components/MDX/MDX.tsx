import React from "react";
import { data, EnumFilename } from "mdx/index";

interface IMDX {
  filename: EnumFilename;
}

export const MDX = ({ filename }: IMDX): React.JSX.Element | null => {
  const mdx = data.find(mdx => mdx.filename === filename);

  if (!mdx) return null;

  const Component = mdx.component;
  return (
    <div className="prose-mdx">
      <Component />
    </div>
  );
};

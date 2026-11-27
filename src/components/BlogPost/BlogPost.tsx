import React from "react";
import { useLocation } from "react-router";
import { data } from "mdx/index";
import { ErrorMessage } from "../ErrorMessage/ErrorMessage";
import { Button } from "../Button/Button";
import { Meta } from "../Meta/Meta";
import { MDX } from "../MDX/MDX";
import { ArrowBackIcon } from "../Icons/MaterialIcons";

interface IBlogPost {
  slug?: string;
}

export const BlogPost = ({
  slug: slugOverride
}: IBlogPost): React.JSX.Element => {
  const location = useLocation();

  const slug = slugOverride || location.pathname.split("/")[2];
  const post = data.find(d => d.url === slug);

  return post ? (
    <div>
      <Meta
        title={post.title}
        description={post.subtitle}
        thumbnail={post.thumbnail}
      />
      {!slugOverride && (
        <div className="mb-8">
          <Button to="/" startIcon={<ArrowBackIcon />}>
            Back to blog
          </Button>
        </div>
      )}
      {post.title && (
        <h1 className="m-0 type-h1 text-foreground">{post.title}</h1>
      )}
      <div className="mb-12">
        {post.date && (
          <p className="mt-0 mb-4 type-body1 text-foreground">
            <strong>{post.date}</strong>
          </p>
        )}
        {post.subtitle && (
          <h2 className="mt-0 mb-8 type-h5 text-foreground">{post.subtitle}</h2>
        )}
      </div>
      {post.filename && (
        <div>
          <MDX filename={post.filename} />
        </div>
      )}
    </div>
  ) : (
    <ErrorMessage code={404} />
  );
};

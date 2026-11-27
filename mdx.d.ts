declare module "*.mdx" {
  const MDXComponent: (props: any) => import("react").JSX.Element;
  export default MDXComponent;
}

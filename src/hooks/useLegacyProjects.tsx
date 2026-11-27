import projects from "data/legacyProjects.json";
import { TLegacyContent } from "../data/interfaces";

export const useLegacyProjects = (): TLegacyContent[] =>
  projects.map(
    ({ type, value, name, ...everythingElse }) =>
      ({
        url: type === "external" ? value : `/projects/${name}`,
        type,
        value,
        name,
        ...everythingElse
      }) as any
  );

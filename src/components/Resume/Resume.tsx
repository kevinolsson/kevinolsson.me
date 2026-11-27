import React from "react";
import { ResumeIntroduction } from "../Resume/ResumeIntroduction";
import { ResumeExperience } from "../Resume/ResumeExperience";
import { ResumeSideProjects } from "../Resume/ResumeSideProjects";
import { ResumeOther } from "../Resume/ResumeOther";
import { ResumeEducation } from "../Resume/ResumeEducation";
import { Meta } from "../Meta/Meta";

/**
 * Experience is the main column. Skills, interests and education sit in a column to
 * its right: inside the layout on desktops, out in the right-hand margin on very wide
 * screens (`2xl`, where experience gets the full layout width), and below the
 * experience on small screens.
 */
export const Resume = (): React.JSX.Element => (
  <React.Fragment>
    <Meta title={"Resume"} />
    <div className="grid grid-cols-[1fr] md:grid-cols-[minmax(0,1fr)_320px] md:gap-x-8 2xl:grid-cols-[100%_320px]">
      <div className="mb-16">
        <ResumeIntroduction />
      </div>
      <div className="md:col-start-1">
        <ResumeExperience />
        <ResumeSideProjects />
      </div>
      <div className="mt-8 md:col-start-2 md:row-start-2 md:mt-0">
        <ResumeOther />
        <ResumeEducation />
      </div>
    </div>
  </React.Fragment>
);

import React from "react";
import { Contact } from "../Contact/Contact";
import { useMapScene } from "./siteMap";

/**
 * The original site's Contact page, as it was, inside the new layout. The map rests on Ubiquiti,
 * where Kevin works now.
 */
export const ContactPage = (): React.JSX.Element => {
  useMapScene("ubiquiti");
  return (
    <div className="pt-10">
      <Contact />
    </div>
  );
};

import React, { useEffect, useState } from "react";
import {get, mustacheDiv, setPageTitle} from "../../common/commonUtilities";
import { ConfigurationWindow, resolveURL } from "../Configuration/configurationModel";
import { Version } from "./aboutModel";

const default_banner: string = `About Pheweb`


declare let window: ConfigurationWindow;
interface Props {}

const { config } = window;

const About = () => {
  const title : string = 'about';
  setPageTitle(title);

  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    get<Version>(resolveURL('/api/version'), (v) => setVersion(v.version));
  }, []);

  const banner: string = config?.userInterface?.about?.banner || default_banner;
  return <div>
    {mustacheDiv(banner, {})}
    {version && <p>PHEWEB VERSION : {version}</p>}
  </div>
}

export default About;

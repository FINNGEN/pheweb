import React, { useContext } from "react";
import { RegionContext, RegionState } from "./RegionContext";
import RegionFinemapSummary from "./Finemapping/RegionFinemapSummary";

interface Props {}

const RegionSummary =  (props : Props) => {
    const { region } = useContext<Partial<RegionState>>(RegionContext);
    if(region) {
        const { phenotype } = region;
        return (<div className="pheno-info">
                <p><b>{phenotype.num_cases?.toLocaleString("en-US")}</b> cases, <b>{phenotype.num_controls?.toLocaleString("en-US")}</b> controls</p>
                <p>{phenotype.category}</p>
                { <RegionFinemapSummary/>}
            </div>)
    } else {
        return (<div/>);
    }
}

export  default RegionSummary;

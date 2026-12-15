import React, { useEffect, useState } from "react";
import { RouteComponentProps } from "react-router-dom";
import ReactTooltip from "react-tooltip";
import 'react-table/react-table.css';
import { ConfigurationWindow } from "../Configuration/configurationModel";
import { setPageTitle } from "../../common/commonUtilities";
import HelpText from "../../common/CommonHelpText";
import CodingModel, { defaultDataset } from "./CodingModel";
import { getTopResults, getByVariant, getByGene } from "./CodingAPI";
import defaultConfig from "./CodingConfig";
import Search from "./CodingSearch";
import CodingTable from "./CodingTable";
import './style.css';

declare let window: ConfigurationWindow;
const config: { [key: string]: any } = window?.config?.userInterface?.coding?.config || defaultConfig;
const dataset: string = window?.config?.userInterface?.coding?.dataset || defaultDataset;

type Props = RouteComponentProps<{ variant?: string, gene?: string }>

export const createTitle = (query: string | undefined) => query ? `coding ${query}` : 'coding';

// template placeholders: {gene}, {actual_variants} (variants shown), {associations} (rows shown)
// and, when the results are filtered, {variants} (variants in the gene) and {threshold}
export const geneNotice = (template: string, gene: string, data: CodingModel.Data): string => {
  const notice = template
    .replace(/{gene}/g, gene.toUpperCase())
    .replace(/{actual_variants}/g, String(new Set(data.results.map(row => row.variant)).size))
    .replace(/{associations}/g, String(data.results.length));
  return data.filter ? notice
    .replace(/{variants}/g, String(data.filter.variants))
    .replace(/{threshold}/g, data.filter.p_value_threshold.toExponential()) : notice;
}

// template placeholders: {variant}, {associations} (rows shown)
export const variantNotice = (template: string, variant: string, data: CodingModel.Data): string =>
  template
    .replace(/{variant}/g, variant)
    .replace(/{associations}/g, String(data.results.length))

// returns undefined when the results are not filtered
export const filterNotice = (template: string, gene: string, data: CodingModel.Data): string | undefined =>
  data.filter && geneNotice(template, gene, data)

const Coding = (props: Props) => {
  const { variant, gene } = props.match.params;
  const query = variant ?? gene;
  setPageTitle(createTitle(query));

  const [codingData, setCodingData] = useState<CodingModel.Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // set to false when the route changes, so responses to the previous query are ignored
    let current = true;
    setCodingData(null);
    setError(null);
    const sink = (data: CodingModel.Data) => { if (current) setCodingData(data); };
    const handler = () => (e: Error) => {
      if (current) setError(`Could not load results for ${query ?? 'top results'}: ${e.message}`);
    };
    if (variant) {
      getByVariant(variant, sink, handler);
    }
    else if (gene) {
      getByGene(gene, sink, handler);
    }
    else {
      getTopResults(sink, handler);
    }
    return () => { current = false; };
  }, [variant, gene]);

  const filtered = gene && codingData && filterNotice(config.filtered ?? defaultConfig.filtered, gene, codingData);

  return (
    <div className="coding">
      <div>
        <ReactTooltip place="left" arrowColor="transparent" offset={{top: -50}} html={true}/>
        <span><h2>{config.title}</h2></span>
        <HelpText text={config.help ?? defaultConfig.help} />
      </div>
      <Search />
      {gene && codingData && (filtered
        ? <div className="alert alert-warning" role="alert">
            <strong>{filtered}</strong>
          </div>
        : <div className="alert alert-info" role="status">
            {geneNotice(config.gene ?? defaultConfig.gene, gene, codingData)}
          </div>)}
      {variant && codingData &&
        <div className="alert alert-info" role="status">
          {variantNotice(config.variant ?? defaultConfig.variant, variant, codingData)}
        </div>}
      {!query &&
        <div className="alert alert-info" role="status">
          {config.top ?? defaultConfig.top}
        </div>}
      <CodingTable data={codingData}
                   error={error}
                   tips={config.tip ?? defaultConfig.tip}
                   dataset={dataset}
                   filename={`coding_${query ?? 'top'}.tsv`}/>
    </div>
  );
}
export default Coding;

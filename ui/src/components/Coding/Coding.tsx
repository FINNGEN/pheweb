import React, { useEffect, useState } from "react";
import { RouteComponentProps } from "react-router-dom";
import ReactTooltip from "react-tooltip";
import 'react-table/react-table.css';
import { ConfigurationWindow } from "../Configuration/configurationModel";
import { mustacheSpan, setPageTitle } from "../../common/commonUtilities";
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

/* Handlebars contexts for the notice templates in CodingConfig.
 * The templates may contain HTML; values are escaped by Handlebars,
 * so gene and variant names from the URL are shown as text.
 */

// context for the gene and filtered templates:
// {{gene}}, {{actual_variants}} (variants shown), {{associations}} (rows shown)
// and, when the results are filtered, {{variants}} (variants in the gene) and {{threshold}}
export const geneContext = (gene: string, data: CodingModel.Data) => ({
  gene: gene.toUpperCase(),
  actual_variants: new Set(data.results.map(row => row.variant)).size,
  associations: data.results.length,
  ...(data.filter && {
    variants: data.filter.variants,
    threshold: data.filter.p_value_threshold.toExponential(),
  }),
});

// context for the variant template: {{variant}}, {{associations}} (rows shown)
export const variantContext = (variant: string, data: CodingModel.Data) => ({
  variant,
  associations: data.results.length,
});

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

  return (
    <div className="coding">
      <div>
        <ReactTooltip place="left" arrowColor="transparent" offset={{top: -50}} html={true}/>
        <span><h2>{config.title}</h2></span>
        <HelpText text={config.help ?? defaultConfig.help} />
      </div>
      <Search />
      {gene && codingData && (codingData.filter
        ? <div className="alert alert-warning" role="alert">
            {mustacheSpan(config.filtered ?? defaultConfig.filtered, geneContext(gene, codingData))}
          </div>
        : <div className="alert alert-info" role="status">
            {mustacheSpan(config.gene ?? defaultConfig.gene, geneContext(gene, codingData))}
          </div>)}
      {variant && codingData &&
        <div className="alert alert-info" role="status">
          {mustacheSpan(config.variant ?? defaultConfig.variant, variantContext(variant, codingData))}
        </div>}
      {!query &&
        <div className="alert alert-info" role="status">
          {mustacheSpan(config.top ?? defaultConfig.top, {})}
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

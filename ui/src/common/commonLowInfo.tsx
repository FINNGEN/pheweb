import { ConfigurationWindow } from "../components/Configuration/configurationModel";

declare let window: ConfigurationWindow;

/* Variants with an imputation INFO score below this threshold are
 * flagged as unreliable (see https://github.com/FINNGEN/pheweb/issues/692).
 * Can be overridden with application.low_info_threshold in config.js.
 */
export const lowInfoThreshold: number =
  window?.config?.application?.low_info_threshold ?? 0.6;

export const lowInfoMessage: string =
  `This is a variant with low imputation confidence (INFO < ${lowInfoThreshold}). The results are likely unreliable.`;

const parseInfo = (value: unknown): number | undefined => {
  if (value === null || value === undefined || value === "") return undefined;
  const info = Number(value);
  return isNaN(info) ? undefined : info;
};

export const isLowInfo = (value: unknown): boolean => {
  const info = parseInfo(value);
  return info !== undefined && info < lowInfoThreshold;
};

/* react-table getTrProps factory: greys out rows whose INFO score
 * (read from the row field `accessor`) is below the threshold and
 * explains why on hover.
 */
export const lowInfoTrProps = (accessor: string) => (_state: any, rowInfo: any) =>
  rowInfo?.original && isLowInfo(rowInfo.original[accessor])
    ? { className: "low-info-variant", title: lowInfoMessage }
    : {};

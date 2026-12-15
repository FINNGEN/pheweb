/* eslint-env jest */

import { createTitle, filterNotice, geneNotice, variantNotice } from "./Coding";
import defaultConfig from "./CodingConfig";
import CodingModel from "./CodingModel";
import { nullLastSort, pValueRepr } from "./CodingColumns";

test('coding title', () => {
    expect(createTitle(undefined)).toBe("coding");
    expect(createTitle("TEST")).toBe("coding TEST");
})

test('nulls sort last in both directions', () => {
    // react-table reverses the result for descending sort
    const sort = (values, desc) => [...values].sort((a, b) => (desc ? -1 : 1) * nullLastSort(a, b, desc));
    expect(sort([2, null, "inf", 1], false)).toEqual([1, 2, "inf", null]);
    expect(sort([2, null, "inf", 1], true)).toEqual(["inf", 2, 1, null]);
})

test('p-value representation', () => {
    expect(pValueRepr(2)).toBe("1.00e-2");
    expect(pValueRepr(400)).toBe("1e-400");
})

test('filter notice', () => {
    const filter = { p_value_threshold: 0.01, min_variants: 19, variants: 120 };
    const results = [{ variant: "2-1-A-G" }, { variant: "2-1-A-G" }, { variant: "2-2-C-T" }] as CodingModel.Row[];
    expect(filterNotice(defaultConfig.filtered, "ttn", { results, filter }))
        .toBe("TTN has 120 coding variants in total, so only associations with p < 1e-2 are shown (2 variants, 3 associations).");
    expect(filterNotice(defaultConfig.filtered, "ttn", { results })).toBeUndefined();
})

test('gene notice', () => {
    const results = [{ variant: "2-1-A-G" }, { variant: "2-1-A-G" }, { variant: "2-2-C-T" }] as CodingModel.Row[];
    expect(geneNotice(defaultConfig.gene, "ttn", { results }))
        .toBe("TTN: 2 coding variants, 3 associations");
})

test('variant notice', () => {
    const results = [{ variant: "14-59320544-A-G" }, { variant: "14-59320544-A-G" }] as CodingModel.Row[];
    expect(variantNotice(defaultConfig.variant, "14-59320544-A-G", { results }))
        .toBe("14-59320544-A-G: 2 associations");
})

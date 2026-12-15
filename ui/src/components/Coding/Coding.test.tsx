/* eslint-env jest */

import * as Handlebars from "handlebars/dist/cjs/handlebars";
import { createTitle, geneContext, variantContext } from "./Coding";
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

const results = [{ variant: "2-1-A-G" }, { variant: "2-1-A-G" }, { variant: "2-2-C-T" }] as CodingModel.Row[];
const filter = { p_value_threshold: 0.01, min_variants: 19, variants: 120 };

test('gene context', () => {
    expect(geneContext("ttn", { results }))
        .toEqual({ gene: "TTN", actual_variants: 2, associations: 3 });
    expect(geneContext("ttn", { results, filter }))
        .toEqual({ gene: "TTN", actual_variants: 2, associations: 3, variants: 120, threshold: "1e-2" });
})

test('gene templates', () => {
    expect(Handlebars.compile(defaultConfig.filtered)(geneContext("ttn", { results, filter })))
        .toBe("<strong>TTN</strong> has 120 coding variants in total, so only associations with p &lt; 1e-2 are shown (2 variants, 3 associations).");
    expect(Handlebars.compile(defaultConfig.gene)(geneContext("ttn", { results })))
        .toBe("<strong>TTN</strong>: 2 coding variants, 3 associations");
})

test('variant template', () => {
    expect(Handlebars.compile(defaultConfig.variant)(variantContext("14-59320544-A-G", { results })))
        .toBe("<strong>14-59320544-A-G</strong>: 3 associations");
})

test('values from the URL are escaped', () => {
    expect(Handlebars.compile(defaultConfig.variant)(variantContext("<img>", { results })))
        .toBe("<strong>&lt;img&gt;</strong>: 3 associations");
})

/* eslint-env jest */

import { createTitle, filterNotice } from "./Coding";
import defaultConfig from "./CodingConfig";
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
    expect(filterNotice(defaultConfig.filtered, "ttn", filter))
        .toBe("TTN has many coding variants (120), so only associations with p < 1e-2 are shown.");
})

import numpy as np
import pandas as pd
from scipy.stats import norm

# Column holding -log10(p) for the conditioned association.
# Regenie based pipelines output it directly; older SAIGE based
# output only has p.value_cond, BETA_cond and SE_cond.
MLOGP_COLUMN = 'mlogp_cond'


def mlogp_from_beta_se(beta: pd.Series, se: pd.Series) -> pd.Series:
    """
    Two sided -log10(p) of the Wald statistic beta/se, computed in
    log space so very small p-values do not underflow to 0.
    """
    z = np.abs(beta.astype(float) / se.astype(float))
    log_p = np.log(2) + norm.logsf(z)
    return -log_p / np.log(10)


def conditional_mlogp(df: pd.DataFrame) -> pd.Series:
    if MLOGP_COLUMN in df.columns:
        return df[MLOGP_COLUMN].astype(float)
    return mlogp_from_beta_se(df['BETA_cond'], df['SE_cond'])


def parse_conditional(path,
                      prob_threshold : float=1):
    df = pd.read_csv(path, sep=' ')
    df['mlogp'] = conditional_mlogp(df)
    df = df[df['mlogp'] >= -np.log10(prob_threshold)]

    # Transformations
    df['id'] = df['SNPID'].str.replace('chr', '', regex=False).str.replace('X', '23', regex=False)
    df['id'] = df['id'].astype(str).replace('_', ':').apply(lambda x: x[::-1].replace('_', '/', 1)[::-1])

    df['varid'] = df['rsid'].astype(str).replace('chr', '', regex=False).str.replace('_', ':', regex=False).str.replace('X', '23', regex=False)
    df['chr'] = df['CHR'].astype(str).replace('chr', '', regex=False)
    df['position'] = df['POS'].astype(int)
    df['end'] = df['POS'].astype(int)
    df['ref'] = df['Allele1']
    df['alt'] = df['Allele2']
    df['maf'] = df['AF_Allele2'].astype(float)
    if 'p.value_cond' in df.columns:
        df['pvalue'] = df['p.value_cond'].astype(float)
    else:
        df['pvalue'] = np.power(10.0, -df['mlogp'])
    df['beta'] = df['BETA_cond'].astype(float).round(3)
    df['sebeta'] = df['SE_cond'].astype(float).round(3)

    # Select and return relevant columns
    df = df[['id', 'varid', 'chr', 'position', 'end', 'ref', 'alt', 'maf', 'pvalue', 'mlogp', 'beta', 'sebeta']]
    return df

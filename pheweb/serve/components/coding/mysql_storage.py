import math
import re
import typing
from contextlib import closing, contextmanager

import pymysql
from google.cloud.exceptions import NotFound
from smart_open import open as smart_open

from .model import CodingDB
from pheweb.serve.data_access.db_util import MysqlDAO
from pheweb.serve.data_access.variant import Variant

# inf enrichment values are stored as 1e300 in coding_variants_annotated
INF_ENRICHMENT = 1e300

# variant is formatted like Variant: chr-pos-ref-alt with 23 as X
RESULTS_SQL_TEMPLATE = """
    SELECT
        p.code AS phenocode,
        p.name AS phenostring,
        CONCAT(IF(a.chr = 23, 'X', a.chr), '-', a.pos, '-', a.ref, '-', a.alt) AS variant,
        a.af,
        a.info,
        a.rsid,
        a.most_severe,
        a.gene_most_severe,
        a.enrichment,
        s.mlogp_add,
        s.beta_add,
        s.mlogp_chip_add,
        s.beta_chip_add,
        s.mlogp_chip_rec,
        s.beta_chip_rec,
        -- stronger GWAS leads that may explain the result, formatted for the UI as
        -- ';'-separated "chr:pos:ref:alt,mlogp,r2,beta,af_alt", strongest first, NULL when there are none
        (
            SELECT GROUP_CONCAT(
                CONCAT_WS(',', e.signal_variant, e.signal_mlogp, IFNULL(e.signal_r2, 'NA'),
                          e.signal_beta, e.signal_af_alt)
                ORDER BY e.signal_mlogp DESC, e.signal_variant SEPARATOR ';')
            FROM coding_explaining_signals e
            WHERE e.variant_id = s.variant_id AND e.phenotype_id = s.phenotype_id
        ) AS possible_explaining_signals,
        -- strongest phenotype for each variant among the returned rows
        ROW_NUMBER() OVER (
            PARTITION BY s.variant_id ORDER BY s.max_mlogp DESC
        ) = 1 AS is_top_pheno
    FROM {summstats} s
    JOIN phenotype p ON p.id = s.phenotype_id
    JOIN coding_variants_annotated a ON a.id = s.variant_id
"""

RESULTS_SQL = RESULTS_SQL_TEMPLATE.format(summstats="coding_summstats")

# the default group_concat_max_len of 1024 bytes fits only ~20 leads,
# longer lists would be cut without an error
GROUP_CONCAT_MAX_LEN = 1024 * 1024
SET_GROUP_CONCAT_MAX_LEN_SQL = "SET SESSION group_concat_max_len = %s"

# coding_summstats_top holds the top rows of coding_summstats (p < 1e-5), all of them are returned
TOP_RESULTS_SQL = RESULTS_SQL_TEMPLATE.format(summstats="coding_summstats_top")

VARIANT_RESULTS_SQL = RESULTS_SQL + "WHERE a.chr = %s AND a.pos = %s AND a.ref = %s AND a.alt = %s"

GENE_RESULTS_SQL = RESULTS_SQL + "WHERE a.gene_most_severe = %s AND s.max_mlogp > %s"

# counts annotated variants, also those without results, so it can only overestimate the result size
GENE_VARIANT_COUNT_SQL = """
    SELECT COUNT(*) AS variants
    FROM coding_variants_annotated
    WHERE gene_most_severe = %s
"""

# each variant has results for about 2600 phenotypes, so genes with at least
# this many variants could return over ~50k rows unless filtered
DEFAULT_LARGE_GENE_MIN_VARIANTS = 19
# keeps the largest gene (TTN) at ~25k rows
DEFAULT_LARGE_GENE_THRESHOLD = 1e-2

# number of suggestions per type
AUTOCOMPLETE_LIMIT = 10

GENE_AUTOCOMPLETE_SQL = """
    SELECT DISTINCT gene_most_severe AS gene
    FROM coding_variants_annotated
    WHERE gene_most_severe LIKE %s
    ORDER BY gene_most_severe
    LIMIT %s
"""

# includes variants without results
VARIANT_AUTOCOMPLETE_SQL = """
    SELECT CONCAT(IF(chr = 23, 'X', chr), '-', pos, '-', ref, '-', alt) AS variant
    FROM coding_variants_annotated
    WHERE variant LIKE %s
    ORDER BY variant
    LIMIT %s
"""

CHROMOSOMES = {str(c): str(c) for c in range(1, 26)}
CHROMOSOMES.update({'X': '23', 'Y': '24', 'M': '25', 'MT': '25'})


def escape_like(value: str) -> str:
    return value.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_')


def variant_prefix(query: str) -> typing.Optional[str]:
    """
    Convert a partial variant typed by the user (1-123-A, chrX_123, ...)
    into a prefix of the variant column (1:123:A, 23:123, ...).

    Returns None if the query does not start with a chromosome.
    """
    fields = re.split(r'[-:_|]', re.sub(r'^chr', '', query.strip(), flags=re.IGNORECASE))
    chrom = CHROMOSOMES.get(fields[0].upper().lstrip('0'))
    if chrom is None:
        return None
    return ':'.join([chrom] + [field.upper() for field in fields[1:]])


def format_row(row: dict) -> dict:
    """
    Format a joined summstats + annotation row into the flat
    row sent to the UI.
    """
    result = dict(row)
    # JSON has no infinity
    if result['enrichment'] is not None and result['enrichment'] >= INF_ENRICHMENT:
        result['enrichment'] = 'inf'
    result['rec_add'] = (row['mlogp_chip_rec'] - row['mlogp_add']
                         if row['mlogp_chip_rec'] is not None and row['mlogp_add'] is not None
                         else None)
    # MySQL returns comparisons as 0/1
    result['is_top_pheno'] = bool(row['is_top_pheno'])
    return result


class CodingMysqlDAO(CodingDB, MysqlDAO):

    def __init__(self,
                 authentication_file,
                 plot_root: str,
                 path_format: str = "{plot_root}{variant}.png",
                 large_gene_min_variants: int = DEFAULT_LARGE_GENE_MIN_VARIANTS,
                 large_gene_threshold: float = DEFAULT_LARGE_GENE_THRESHOLD):
        MysqlDAO.__init__(self, authentication_file)
        self.plot_root = plot_root
        self.path_format = path_format
        # genes with at least this many variants only return results below large_gene_threshold,
        # smaller genes return all results
        self.large_gene_min_variants = large_gene_min_variants
        self.large_gene_threshold = large_gene_threshold

    def get_top_results(self):
        # the encoded result is cached in the service
        return self._fetch_results(TOP_RESULTS_SQL)

    @contextmanager
    def _results_cursor(self):
        """Cursor on a new connection, set up for the results queries."""
        with closing(self.get_connection()) as conn:
            with conn.cursor(pymysql.cursors.DictCursor) as cursor:
                cursor.execute(SET_GROUP_CONCAT_MAX_LEN_SQL, (GROUP_CONCAT_MAX_LEN,))
                yield cursor

    def _fetch_results(self, sql: str, params: typing.Optional[tuple] = None):
        with self._results_cursor() as cursor:
            cursor.execute(sql, params)
            rows = cursor.fetchall()
        return {'results': [format_row(row) for row in rows]}

    def get_by_variant(self, variant: Variant):
        return self._fetch_results(VARIANT_RESULTS_SQL,
                                   (variant.chr, variant.pos, variant.ref, variant.alt))

    def get_by_gene(self, gene: str):
        with self._results_cursor() as cursor:
            cursor.execute(GENE_VARIANT_COUNT_SQL, (gene,))
            variants = cursor.fetchall()[0]['variants']
            filtered = variants >= self.large_gene_min_variants
            if filtered:
                min_mlogp = -math.log10(self.large_gene_threshold)
            else:
                # max_mlogp is >= 0, so -1 keeps every row
                min_mlogp = -1
            cursor.execute(GENE_RESULTS_SQL, (gene, min_mlogp))
            rows = cursor.fetchall()
        result = {'results': [format_row(row) for row in rows]}
        if filtered:
            # tells the UI that only part of the results are shown
            result['filter'] = {
                'p_value_threshold': self.large_gene_threshold,
                'min_variants': self.large_gene_min_variants,
                'variants': variants,
            }
        return result

    def get_autocomplete(self, query: str):
        query = query.strip()
        if query == '':
            return []
        like = escape_like(query)
        prefix = variant_prefix(query)
        with closing(self.get_connection()) as conn:
            with conn.cursor(pymysql.cursors.DictCursor) as cursor:
                cursor.execute(GENE_AUTOCOMPLETE_SQL, (like + '%', AUTOCOMPLETE_LIMIT))
                genes = cursor.fetchall()
                variants = []
                if prefix is not None:
                    cursor.execute(VARIANT_AUTOCOMPLETE_SQL, (escape_like(prefix) + '%', AUTOCOMPLETE_LIMIT))
                    variants = cursor.fetchall()
        return ([{'type': 'gene', 'value': row['gene'], 'label': row['gene']} for row in genes] +
                [{'type': 'variant', 'value': row['variant'], 'label': row['variant']} for row in variants])

    def get_cluster_plot(self, variant):
        # plots are named chr_pos_ref_alt with 23 as X
        cpra = variant.split(':')
        if cpra[0] == '23':
            cpra[0] = 'X'
        path = self.path_format.format(plot_root=self.plot_root, variant='_'.join(cpra))
        try:
            with smart_open(path, 'rb') as file:
                return file.read()
        except (FileNotFoundError, NotFound):
            return None
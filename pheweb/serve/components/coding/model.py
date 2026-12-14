# -*- coding: utf-8 -*-
"""
Coding data model classes.

DAO, DTO classes and interfaces.
"""
import abc
import typing
from dataclasses import dataclass


class CodingDB(abc.ABC):
    """
    Coding DB.

    Abstract class for coding dao.
    """
    @abc.abstractmethod
    def get_top_results(self):
        pass

    @abc.abstractmethod
    def get_by_variant(self, query):
        pass
    
    @abc.abstractmethod
    def get_by_gene(self, query):
        """
        Results for coding variants in a gene.

        Returns {"results": [...]}. When the results have been filtered,
        also "filter": {"p_value_threshold": float, "min_variants": int,
        "variants": int}: genes with at least min_variants variants only
        return results with p < p_value_threshold.
        """
        pass

    @abc.abstractmethod
    def get_autocomplete(self, query):
        """
        Suggest genes and variants matching a search query.

        Returns [{"type": "gene" | "variant", "value": ..., "label": ...}]
        """
        pass

    @abc.abstractmethod
    def get_cluster_plot(self, variant):
        pass




@dataclass
class JeevesContext:
    """
    Jeeves context.

    Type interface for the jeeves context.
    """

    coding_dao: typing.Optional[CodingDB]

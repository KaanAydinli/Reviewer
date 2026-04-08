from __future__ import annotations

from ..models.latex_object import LatexEnvironment, LatexObject


def all_nodes(nodes: list[LatexObject]) -> list[LatexObject]:
    """Flatten a LatexObject tree into a single depth-first list."""
    result = []
    for node in nodes:
        result.append(node)
        if isinstance(node, LatexEnvironment):
            result.extend(all_nodes(node.children))
    return result

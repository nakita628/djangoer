"""The ER diagram as a picture, drawn by er-chart.

The layout, the wires and the drawing are the ones Studio's canvas is drawn with, so the file
`djangoer er` writes and the one Studio downloads agree. What is done here is the schema as
er-chart reads it: Django's kinds of relation as the two it draws (a line for a foreign key the
database checks, dashes for everything it does not), and an enum cut to the values worth a card.
"""

from __future__ import annotations

from typing import Any, Literal, cast, get_args

import er_chart

from .er import is_key, loose

# An enum with more values than this (time zones, countries) shows the first ones and how many
# are left: the docs list every value, and one card would otherwise set the height of the whole
# picture. `djangoer er --enum-values` changes it.
ENUM_ROWS = 12

# How the wires run: from field to field in a curve, or along the grid and round the cards.
WireStyle = Literal["curved", "orthogonal"]
WIRE_STYLES: tuple[WireStyle, ...] = get_args(WireStyle)

# The indexes a card lists; one of another kind (PostgreSQL's exclusion constraint) is the docs'.
INDEX_TYPES = frozenset(["id", "normal", "unique", "fulltext"])


def _origin(relation: dict[str, Any]) -> str:
    """Where a relation came from, as er-chart draws it. Dashed (`declared`) is "nothing in the
    database enforces this": a generic relation, a ForeignKey with `db_constraint=False`, a
    ForeignObject. A many-to-many without `through` is a kind of its own."""
    if relation["origin"] == "implicit-many-to-many":
        return "implicit-many-to-many"
    return "declared" if relation["origin"] != "inferred" or loose(relation) else "inferred"


def _action(action: str | None) -> str | None:
    """A referential action as er-chart captions it: `SET_NULL` is read as `SetNull`, which it
    writes "set null"."""
    return None if action is None else "".join(word.capitalize() for word in action.split("_"))


def _enum(enum: dict[str, Any], rows: int | None) -> dict[str, Any]:
    """An enum's card: every value, or as many as `rows` with the last one saying how many more
    there are. None is no limit."""
    values = [
        {
            "name": value["name"],
            # The group of grouped choices beside the stored value: `vhs · Video`.
            "dbName": " · ".join(
                part for part in (value["dbName"] or "", value.get("group") or "") if part
            )
            or None,
        }
        for value in enum["values"]
    ]
    if rows is not None and len(values) > rows:
        shown = values[: max(rows - 1, 0)]
        values = [*shown, {"name": f"… {len(values) - len(shown)} more", "dbName": None}]
    return {"name": enum["name"], "dbName": enum["dbName"], "values": values}


def _model(model: dict[str, Any], *, enums: bool) -> dict[str, Any]:
    return {
        "name": model["name"],
        "dbName": model["dbName"],
        "primaryKey": model["primaryKey"],
        "fields": [
            {
                "name": field["name"],
                # Without the enums' cards an enum field is a column like any other.
                "kind": field["kind"] if enums or field["kind"] != "enum" else "scalar",
                "type": field["type"],
                "isList": field["isList"],
                "isRequired": field["isRequired"],
                "isId": is_key(model, field),
                "isUnique": field["isUnique"],
                "isForeignKey": field["isForeignKey"],
                "documentation": field["documentation"],
                "attributes": field["attributes"],
            }
            for field in model["fields"]
        ],
        "indexes": [
            {"type": index["type"], "fields": index["fields"]}
            for index in model["indexes"]
            if index["type"] in INDEX_TYPES
        ],
    }


def diagram(
    schema: dict[str, Any],
    *,
    enum_rows: int | None = ENUM_ROWS,
    enums: bool = True,
    wire_style: WireStyle = "curved",
) -> dict[str, Any]:
    """A schema as er-chart draws it. `enum_rows` is how many values an enum's card shows (None
    for all of them), and without `enums` there is no enum card."""
    names = {model["name"] for model in schema["models"]}
    return {
        "models": [_model(model, enums=enums) for model in schema["models"]],
        "relations": [
            {
                "origin": _origin(relation),
                "name": relation["name"],
                "from": relation["from"],
                "to": relation["to"],
                "onDelete": _action(relation["onDelete"]),
                "onUpdate": _action(relation["onUpdate"]),
            }
            for relation in schema["relations"]
            if relation["from"]["model"] in names and relation["to"]["model"] in names
        ],
        "enums": [_enum(enum, enum_rows) for enum in schema["enums"]] if enums else [],
        "wireStyle": wire_style,
    }


def _input(schema: dict[str, Any], **options: Any) -> er_chart.DiagramInput:
    # Built from the schema's JSON, whose shape is er-chart's own.
    return cast("er_chart.DiagramInput", diagram(schema, **options))


def svg(schema: dict[str, Any], **options: Any) -> str:
    """The diagram of a schema as one SVG document."""
    return er_chart.render_svg(_input(schema, **options))


def png(schema: dict[str, Any], **options: Any) -> bytes:
    """The diagram of a schema as a PNG, at twice its size."""
    return er_chart.render_png(_input(schema, **options))

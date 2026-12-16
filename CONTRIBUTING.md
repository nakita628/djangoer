# Contributing

| Path                | What it is                                                                   |
| ------------------- | ---------------------------------------------------------------------------- |
| `packages/djangoer` | The Python package: the CLI, the Studio server and its API                   |
| `packages/studio`   | The Studio client, built into `packages/djangoer/src/djangoer/studio/static` |
| `examples/blog`     | A Django project to open Studio on                                           |

Python is managed with [uv](https://docs.astral.sh/uv/), the client with [pnpm](https://pnpm.io/).

## Development

```bash
uv sync                # the Python workspace
pnpm install           # the client's dependencies
pnpm build             # build the client into the package
```

Open Studio on the example:

```bash
cd examples/blog
uv run python manage.py migrate
uv run python manage.py seed
uv run djangoer studio
```

`pnpm dev` beside that server gives the client hot reload.

## Checks

```bash
uv run just check        # lint, types, pytest and the client's unit tests
uv run just test-e2e     # Studio in Chromium (Playwright), on a copy of examples/blog
uv run just openapi      # after changing the API: openapi.json, then the client's types and hooks
```

## Release

Bump `version` in `packages/djangoer/pyproject.toml` and merge to `main`: once CI has passed, the
Release workflow tags the commit and publishes to PyPI.

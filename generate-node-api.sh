#!/usr/bin/env bash
# Generate a Node.js (Fastify 5 + TypeScript) Web API from an OAS file.
# Usage: ./generate-node-api.sh <oas-file> [packageName] [outputDir]
#   e.g. ./generate-node-api.sh features/GroundEventOAS.yaml
#        -> package GroundEvent.Node.Api, project in APIs/GroundEvent.Node.Api
#
# First run scaffolds the project from templates/node-fastify, installs the latest dependency
# versions and runs the contract-first generator. Running it again on an existing project only
# refreshes openapi/openapi.yaml and regenerates src/generated, never your handlers.
# Set SKIP_INSTALL=1 to skip `npm install` and the verification steps.
set -euo pipefail

if [[ $# -lt 1 || "$1" == "-h" || "$1" == "--help" ]]; then
  echo "Usage: $0 <oas-file> [packageName] [outputDir]" >&2
  exit 1
fi

OAS_FILE="$1"
if [[ ! -f "$OAS_FILE" ]]; then
  echo "Error: OAS file not found: $OAS_FILE" >&2
  exit 1
fi

for TOOL in node npm; do
  if ! command -v "$TOOL" >/dev/null 2>&1; then
    echo "Error: $TOOL not found on PATH (Node.js 22+ required)" >&2
    exit 1
  fi
done
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if (( NODE_MAJOR < 22 )); then
  echo "Error: Node.js 22 or newer is required (found $(node -v))" >&2
  exit 1
fi

# Derive a PascalCase name from the file name, ignoring any directory:
# features/GroundEventOAS.yaml / ground-event.oas.yaml -> GroundEvent
BASE_NAME="$(basename "$OAS_FILE")"
BASE_NAME="${BASE_NAME%.*}"
BASE_NAME="$(printf '%s' "$BASE_NAME" | sed -E 's/[._-]?(oas|OAS|openapi|OpenApi|OpenAPI|swagger|Swagger)$//')"
FEATURE="$(printf '%s' "$BASE_NAME" | awk -F'[-_. ]+' '{ for (i = 1; i <= NF; i++) printf "%s%s", toupper(substr($i,1,1)), substr($i,2) }')"

# Package precedence: CLI argument > info.x-package-name in the OAS file > <Feature>.Node.Api
OAS_PACKAGE_NAME="$(sed -nE 's/^[[:space:]]+x-package-name:[[:space:]]*["'"'"']?([A-Za-z0-9_.]+)["'"'"']?[[:space:]]*$/\1/p' "$OAS_FILE" | head -1)"
# x-package-name is language-neutral (e.g. Foo.Api); give it the Node suffix (Foo.Node.Api).
if [[ -n "$OAS_PACKAGE_NAME" && "$OAS_PACKAGE_NAME" != *.Node.Api ]]; then
  OAS_PACKAGE_NAME="${OAS_PACKAGE_NAME%.Api}.Node.Api"
fi
PACKAGE_NAME="${2:-${OAS_PACKAGE_NAME:-${FEATURE}.Node.Api}}"
OUTPUT_DIR="${3:-APIs/${PACKAGE_NAME}}"

# npm package name: kebab-case of the package without its ".Node" segment (GroundEvent.Node.Api -> ground-event-api)
NPM_NAME="$(printf '%s' "${PACKAGE_NAME/.Node./.}" | sed -E 's/([a-z0-9])([A-Z])/\1-\2/g; s/[^A-Za-z0-9]+/-/g; s/^-+|-+$//g' | tr '[:upper:]' '[:lower:]')"

# Local development port from the OAS servers list (http://localhost:3000/api/v1 -> 3000).
PORT="$(sed -nE 's#^[[:space:]]*-[[:space:]]*url:[[:space:]]*["'"'"']?https?://(localhost|127\.0\.0\.1):([0-9]+).*#\2#p' "$OAS_FILE" | head -1)"
PORT="${PORT:-3000}"

echo "OAS file : $OAS_FILE"
echo "Package  : $PACKAGE_NAME ($NPM_NAME)"
echo "Output   : $OUTPUT_DIR"
echo "Port     : $PORT"

# Validate the contract before generating anything.
if command -v openapi-generator-cli >/dev/null 2>&1; then
  openapi-generator-cli validate -i "$OAS_FILE"
else
  npx --yes @redocly/cli@latest lint --extends=minimal "$OAS_FILE"
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE_DIR="$SCRIPT_DIR/templates/node-fastify"

if [[ -f "$OUTPUT_DIR/package.json" ]]; then
  echo "Existing project found: refreshing the contract and src/generated only."
  mkdir -p "$OUTPUT_DIR/openapi"
  cp "$OAS_FILE" "$OUTPUT_DIR/openapi/openapi.yaml"
else
  mkdir -p "$OUTPUT_DIR"
  cp -R "$TEMPLATE_DIR/." "$OUTPUT_DIR/"
  mkdir -p "$OUTPUT_DIR/openapi"
  cp "$OAS_FILE" "$OUTPUT_DIR/openapi/openapi.yaml"
  cp "$OUTPUT_DIR/.env.example" "$OUTPUT_DIR/.env"

  # Fill the template placeholders.
  while IFS= read -r -d '' FILE; do
    PKG="$PACKAGE_NAME" NPM="$NPM_NAME" PORT="$PORT" \
      perl -pi -e 's/__PACKAGE_NAME__/$ENV{PKG}/g; s/__NPM_NAME__/$ENV{NPM}/g; s/__PORT__/$ENV{PORT}/g' "$FILE"
  done < <(grep -rl --null --exclude-dir=openapi -e '__PACKAGE_NAME__' -e '__NPM_NAME__' -e '__PORT__' "$OUTPUT_DIR")

  if [[ "${SKIP_INSTALL:-0}" != "1" ]]; then
    # No version pins: npm resolves the latest releases and records them in package.json.
    (
      cd "$OUTPUT_DIR"
      npm install --save fastify fastify-plugin @fastify/cors @fastify/helmet @fastify/rate-limit \
        @fastify/swagger @fastify/swagger-ui jose zod
      # openapi-typescript (latest) only supports TypeScript 5.x; TypeScript 6/7 are not yet supported by the whole toolchain.
      npm install --save-dev typescript@5 tsx vitest @types/node openapi-typescript yaml ajv ajv-formats \
        eslint @eslint/js typescript-eslint eslint-config-prettier globals prettier
    )
  fi
fi

if [[ "${SKIP_INSTALL:-0}" == "1" ]]; then
  echo "SKIP_INSTALL=1: run 'npm install && npm run generate && npm run check' in $OUTPUT_DIR"
  exit 0
fi

(
  cd "$OUTPUT_DIR"
  npm run generate
  npm run format >/dev/null
  npm run check
  npm run build
)

echo "Done. Project: $OUTPUT_DIR  (cd $OUTPUT_DIR && npm run dev)"

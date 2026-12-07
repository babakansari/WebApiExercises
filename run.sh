#!/usr/bin/env bash
# Run a generated API with hot reload.
# Usage: ./run.sh <Name> [extra dotnet watch run args]
#   e.g. ./run.sh GroundEvent  -> APIs/GroundEvent.Dotnet.Api/src/GroundEvent.Dotnet.Api.csproj
#        ./run.sh Hello        -> APIs/Hello.Dotnet.Api/src/Hello.Dotnet.Api.csproj

set -e

script_dir="$(cd "$(dirname "$0")" && pwd)"

if [[ $# -lt 1 || "$1" == "-h" || "$1" == "--help" ]]; then
  echo "Usage: $0 <Name> [extra dotnet watch run args]" >&2
  echo "Available APIs:" >&2
  for dir in "$script_dir"/APIs/*.Dotnet.Api; do
    [[ -d "$dir" ]] && echo "  $(basename "$dir" .Dotnet.Api)" >&2
  done
  exit 1
fi

name="${1%.Api}"
name="${name%.Dotnet}"
shift

package="$name.Dotnet.Api"
project="$script_dir/APIs/$package/src/$package.csproj"

if [[ ! -f "$project" ]]; then
  echo "Error: project not found: $project" >&2
  exit 1
fi

exec dotnet watch run --project "$project" --launch-profile OpenAPI "$@"

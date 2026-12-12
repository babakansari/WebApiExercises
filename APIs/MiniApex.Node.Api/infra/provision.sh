#!/usr/bin/env bash
# Provisions the InfraStack (DynamoDB product prices table) defined in lib/infra-stack.ts.
# This creates billable AWS resources. Usage: ./provision.sh [extra `cdk deploy` args, e.g. --require-approval never]
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

export AWS_PROFILE="${AWS_PROFILE:-miniapex-dev}"
export AWS_REGION="${AWS_REGION:-us-east-2}"
export AWS_DEFAULT_REGION="$AWS_REGION"
STACK_NAME="InfraStack"

command -v aws >/dev/null || { echo "aws CLI is required" >&2; exit 1; }

echo "==> Verifying AWS credentials (profile: $AWS_PROFILE, region: $AWS_REGION)"
ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)" || {
  echo "Could not authenticate with profile '$AWS_PROFILE'. Refresh your credentials and retry." >&2
  exit 1
}
export CDK_DEFAULT_ACCOUNT="$ACCOUNT_ID"
export CDK_DEFAULT_REGION="$AWS_REGION"
echo "    account: $ACCOUNT_ID"

if [ ! -d node_modules ]; then
  echo "==> Installing dependencies"
  npm ci
fi

echo "==> Running tests"
npm test --silent

if ! aws cloudformation describe-stacks --stack-name CDKToolkit >/dev/null 2>&1; then
  echo "==> Bootstrapping CDK in aws://$ACCOUNT_ID/$AWS_REGION"
  npm run --silent cdk -- bootstrap "aws://$ACCOUNT_ID/$AWS_REGION"
fi

echo "==> Deploying $STACK_NAME"
npm run --silent cdk -- deploy "$STACK_NAME" "$@"

echo "==> Table name:"
aws cloudformation describe-stack-resources --stack-name "$STACK_NAME" \
  --query "StackResources[?ResourceType=='AWS::DynamoDB::GlobalTable'].PhysicalResourceId" --output text
echo "Set PRICES_TABLE_NAME in the API's .env to this value."

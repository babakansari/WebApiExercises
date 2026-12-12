# MiniApex CDK project

This is a separate CDK TypeScript project for MiniApex infrastructure. It defines
one on-demand DynamoDB pricing table, keyed by the string `sku`. Price items can
also contain `amountMinor` and `currency`, as described by the API contract;
DynamoDB does not enforce those non-key attributes. The table is named
`ProductPrices`, and the API's
`GET /v1/prices/{sku}` handler reads from it (configured with `PRICES_TABLE_NAME`,
`AWS_REGION` and `AWS_PROFILE`; the runtime identity needs `dynamodb:GetItem`).
Do not change `tableName`: renaming a deployed table makes CloudFormation replace it.
The stack does not yet define a VPC.

The table uses a retain removal policy: if deployed, deleting the stack or
replacing the table leaves the old table and its data in AWS, potentially
incurring charges until manually removed. On-demand billing does not guarantee
free usage.

Run the commands below from this `infra` directory. They run locally without
creating AWS resources:

```bash
npm run build
npm test
npm run cdk -- synth
```

Do not run `cdk bootstrap` or `cdk deploy` for the local-only POC: both create
AWS resources, which may incur charges. To provision the stack in AWS on purpose,
run `./provision.sh` (uses `AWS_PROFILE`/`AWS_REGION`, defaulting to
`miniapex-dev`/`us-east-2`; bootstraps CDK if needed, then deploys `InfraStack`).

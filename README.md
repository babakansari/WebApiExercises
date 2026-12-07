# Generate APIs from an OpenAPI specification

This repository generates server projects from an OpenAPI Specification (OAS) YAML file using either **ASP.NET Core** or **Node.js / TypeScript (Fastify)**. Both approaches use the same contract; choose the language you want after preparing it.

Run the commands below from the repository root.

## Prepare the shared OAS contract

Create or update an OAS 3.0.3 YAML file in [`features/`](./features), next to its requirements. For example, [`features/GroundEventOAS.yaml`](./features/GroundEventOAS.yaml) is based on [`features/GroundEventReadme.md`](./features/GroundEventReadme.md), and [`features/BookingSystemOAS.yaml`](./features/BookingSystemOAS.yaml) is another ready-to-use contract. To start from an example, copy [`features/TemplateOAS.yaml`](./features/TemplateOAS.yaml) and replace its sample operations, schemas, and configuration.

Alternatively, use the [`/api-oas`](./.github/skills/api-oas/SKILL.md) skill in Copilot Chat to write a contract from a requirements document. The skill follows [`API-Design-System.yaml`](./API-Design-System.yaml). Review the contract before generation. Include example values in schemas to populate generated sample responses and a versioned `servers` path such as `/api/v1` for the API routes.

Each generation script accepts the contract path and optional package name and output directory. Both validate the input before generating. By default, the scripts use `info.x-package-name` if present or derive the feature name from the file name, ignoring its directory and the `OAS` suffix. They add a language-specific suffix, so `features/GroundEventOAS.yaml` defaults to `GroundEvent.Dotnet.Api` or `GroundEvent.Node.Api`, respectively, under `APIs/`. An explicit package name takes precedence over the OAS name.

## ASP.NET Core Web API

### Prerequisites

| Tool | Check | Install |
|------|-------|---------|
| OpenAPI Generator CLI | `openapi-generator-cli version` | `npm install -g @openapitools/openapi-generator-cli` |
| Java (used by the generator) | `java -version` | e.g. `brew install openjdk` |
| .NET SDK 10 | `dotnet --list-sdks` | https://dotnet.microsoft.com/download |

### Generate from the OAS

Use an existing or newly prepared contract in [`features/`](./features), for example:

```bash
./generate-webapi.sh features/GroundEventOAS.yaml
# Or use the booking example:
./generate-webapi.sh features/BookingSystemOAS.yaml
```
For Ground Event, this validates the spec and generates `APIs/GroundEvent.Dotnet.Api/src/GroundEvent.Dotnet.Api.csproj`.

You can override the package name and output folder:
```bash
./generate-webapi.sh <oas-file> [packageName] [outputDir]
./generate-webapi.sh features/GroundEventOAS.yaml MyCompany.GroundEvent.Dotnet.Api APIs/MyCompany.GroundEvent.Dotnet.Api
```

The underlying generator command for this example is equivalent to the following (the script also detects namespace collisions and flattens the generated project into `src/`):
```bash
openapi-generator-cli generate \
  -i features/GroundEventOAS.yaml \
  -g aspnetcore \
  -o APIs/GroundEvent.Dotnet.Api \
  -t templates/aspnetcore \
  --model-name-mappings GroundEvent=GroundEventModel \
  --additional-properties=packageName=GroundEvent.Dotnet.Api,aspnetCoreVersion=10.0,buildTarget=program,operationResultTask=true,operationModifier=virtual,generateBody=true,nullableReferenceTypes=true,useSwashbuckle=true,apiVersionNumber=1.0,apiVersionGroup=v1,apiVersionMajor=1,apiVersionMinor=0,apiRoutePrefix=/api,hasModels=true
```
If running it directly, account for the generator's nested output layout; use the script for the layout expected by the runner.

| Option | Effect |
|--------|--------|
| `aspnetCoreVersion=10.0` | Targets ASP.NET Core 10 (match your installed SDK) |
| `buildTarget=program` | Creates a runnable app (`library` creates a class library instead) |
| `operationModifier=virtual`, `generateBody=true` | Creates concrete controllers with method bodies. Abstract controllers are not registered by ASP.NET Core, so Swagger would show *"No operations defined in spec!"* |
| `-t templates/aspnetcore` | Uses the custom [`controller.mustache`](./templates/aspnetcore/controller.mustache) and [`model.mustache`](./templates/aspnetcore/model.mustache) (see below) |
| `--model-name-mappings` | Added automatically by the script when a model name clashes with a package namespace segment (e.g. `GroundEvent` in `GroundEvent.Dotnet.Api`) |
| `operationResultTask=true` | Makes controller methods return `Task<IActionResult>` |
| `useSwashbuckle=true` | Adds Swagger UI |
| `apiVersion*`, `apiRoutePrefix` | Derived by the script from the OAS `servers` path (see API versioning below) |

The custom controller template makes every operation:
- return the **sample DTO from the OAS** with the operation's success status code, e.g. `201` for create;
- throw `NotImplementedException` when the success response has no body (e.g. `204` delete).

The sample is a plain C# object, not a JSON string parsed at runtime: the custom model template gives
every generated model a `Sample` property built from the OAS `example` values, and controllers return
`GroundEventType.Sample`, `new List<GroundEventType> { GroundEventType.Sample }`, and so on. Nested
models reuse each other's `Sample`, so the whole sample graph is compile-time checked.

It intentionally does **not** emit `[Authorize]` for the spec's security schemes, because the generated `Startup` does not configure authentication and every request would fail. Add authentication when you implement the API.

#### API versioning

The script reads the version segment of the OAS `servers` path (`https://.../api/v1` → prefix `/api`,
version `1.0`) and the templates turn it into real ASP.NET Core API versioning rather than a hard-coded
path, following the [Asp.Versioning](https://github.com/dotnet/aspnet-api-versioning) conventions:

```csharp
[ApiController]
[ApiVersion("1.0")]
public class GroundEventTypesApiController : ControllerBase
{
    [HttpGet]
    [Route("/api/v{version:apiVersion}/groundeventtypes")]
    [MapToApiVersion("1.0")]
    ...
```

`Startup` registers `AddApiVersioning(...).AddMvc().AddApiExplorer(...)` with
`UrlSegmentApiVersionReader`, `ReportApiVersions` (responses carry an `api-supported-versions` header)
and `SubstituteApiVersionInUrl`, so the OpenAPI document published at `/openapi/v1/openapi.json`
shows the concrete `/api/v1/...` paths. To add a version later, annotate the controller or action with
the extra `[ApiVersion]`/`[MapToApiVersion]` values and add a matching `SwaggerDoc` entry.

### Build, run, and access Swagger

Use the runner for hot reload with the `OpenAPI` launch profile:
```bash
./run-webapi.sh GroundEvent
# Or, after generating the booking example:
bash ./run-webapi.sh BookingSystem
```

Alternatively, build and run the generated project directly:
```bash
dotnet build APIs/GroundEvent.Dotnet.Api/src/GroundEvent.Dotnet.Api.csproj
dotnet run --project APIs/GroundEvent.Dotnet.Api/src/GroundEvent.Dotnet.Api.csproj --launch-profile OpenAPI
```
With the `OpenAPI` launch profile:

| URL | What it shows |
|-----|---------------|
| [http://localhost:5000/openapi](http://localhost:5000/openapi) (or [https://localhost:5001/openapi](https://localhost:5001/openapi)) | Swagger UI |
| [http://localhost:5000/openapi/v1/openapi.json](http://localhost:5000/openapi/v1/openapi.json) | Generated OpenAPI spec for v1 |

The runner looks for `APIs/<Name>.Dotnet.Api/src/<Name>.Dotnet.Api.csproj`. For a custom output directory or package name that does not follow that layout, run `dotnet` with the actual project path instead. Without the `OpenAPI` profile, use the URL printed in the console and append `/openapi`.

### Implement the API
Replace the sample bodies in the generated controllers (`Controllers/*Api.cs`) with real logic, or subclass the controllers and override the `virtual` methods. Protect edited generated files in `APIs/<PackageName>/.openapi-generator-ignore` so regeneration does not overwrite them. Ignore patterns apply to the generator's nested paths; for example, use `**/Controllers/GroundEventsApi.cs`. Hand-written files not produced by the generator are preserved.

### Generate and implement from a prompt with the agent

The [`api-webapi-generator`](./.github/agents/api-webapi-generator.agent.md) agent is a .NET-specific alternative: **you don't have to write the OAS YAML file yourself.** Describe the API feature, or point at a requirements file, and it works without stopping for confirmation:

1. **Checks the tools:** detects the installed generator, Java and .NET SDK versions.
2. **Writes the contract first:** creates the OAS YAML file in `features/` (e.g. `features/GroundEventOAS.yaml`) using the [`api-oas`](./.github/skills/api-oas/SKILL.md) skill and [`API-Design-System.yaml`](./API-Design-System.yaml), then validates it.
3. **Generates the server:** runs `./generate-webapi.sh features/<Feature>OAS.yaml` on that contract, so the code normally lands in `APIs/<Feature>.Dotnet.Api` with the custom templates and API versioning.
4. **Implements:** writes the controllers, services, validation and `ProblemDetail` error handling.
5. **Tests:** writes xUnit integration tests, then runs `dotnet build` and `dotnet test` and fixes failures.
6. **Reports:** lists the endpoints, the decisions it made on its own, and any departures from the design standards.

#### How to use it
1. Open Copilot Chat in VS Code.
2. Select **api-webapi-generator** in the agent picker.
3. Send a prompt, for example:
   ```text
   Implement #features/GroundEventReadme.md as a .NET Web API
   ```
   or describe the feature directly:
   ```text
   Build a Customer Orders API: list, get by id, create, update and delete orders
   (id, customerId, items[], total, status: Pending|Shipped|Cancelled, createdUtc).
   ```

To run it without approval prompts, allow its terminal commands in VS Code settings, e.g. `"chat.tools.terminal.autoApprove": { "openapi-generator-cli": true, "dotnet": true, "java": true, "npx": true }`. Setting names vary between VS Code versions.

> **Note:** the agent is contract-first — it never generates code before the OAS file exists and validates, and it generates through `generate-webapi.sh` (using the same templates and `APIs/` layout as the script) rather than calling `openapi-generator-cli generate` itself. The resulting OAS can also be used for Node.js generation.

#### Which .NET workflow to use

| You have... | Use |
|-------------|-----|
| A reviewed or approved OAS YAML file, and you only want generated code | `generate-webapi.sh` |
| A feature description or requirements document, and you want a working .NET API end to end | `api-webapi-generator` agent |
| Requirements, and you want to review the contract before generating code | `/api-oas` skill, then `generate-webapi.sh` |

## Node.js / TypeScript API

### Prerequisites

Install Node.js 22 or newer and npm; check them with `node --version` and `npm --version`. Unlike the .NET generator, Node generation does not require Java or OpenAPI Generator CLI: it validates with Redocly via `npx` if the CLI is not installed. If `openapi-generator-cli` is on the path, the script uses it instead, and Java is required for that validation.

### Generate from the OAS

Use the same contract in [`features/`](./features), for example:

```bash
./generate-node-api.sh features/GroundEventOAS.yaml
# Or use the booking example:
./generate-node-api.sh features/BookingSystemOAS.yaml
```

The Ground Event project is generated in `APIs/GroundEvent.Node.Api`. Override the package name and output directory if needed:

```bash
./generate-node-api.sh <oas-file> [packageName] [outputDir]
./generate-node-api.sh features/GroundEventOAS.yaml MyCompany.GroundEvent.Node.Api APIs/MyCompany.GroundEvent.Node.Api
```

The script validates the spec, scaffolds [`templates/node-fastify/`](./templates/node-fastify), installs current dependency versions (using TypeScript 5), generates code, and runs typecheck, lint, tests and build. It copies the contract to the generated project's `openapi/openapi.yaml`. The route prefix comes from the OAS `servers` list; the local port comes from its localhost server, or defaults to 3000.

Set `SKIP_INSTALL=1` to scaffold without installing dependencies, generating code or running checks. For a newly scaffolded project, the template does not yet list dependencies, so install them before generating and checking:

```bash
cd APIs/GroundEvent.Node.Api
npm install --save fastify fastify-plugin @fastify/cors @fastify/helmet @fastify/rate-limit \
  @fastify/swagger @fastify/swagger-ui jose zod
npm install --save-dev typescript@5 tsx vitest @types/node openapi-typescript yaml ajv ajv-formats \
  eslint @eslint/js typescript-eslint eslint-config-prettier globals prettier
npm run generate
npm run check
npm run build
```

### Run and access Swagger

Start the generated project with hot reload:

```bash
./run-node-api.sh GroundEvent
# Or, after generating the booking example:
bash ./run-node-api.sh BookingSystem
```

The runner looks for `APIs/<Name>.Node.Api` and installs dependencies if `node_modules` is missing. For a custom output directory or package name that does not follow that layout, use `cd <outputDir> && npm run dev` instead. Settings come from the generated project's `.env`; the example contracts use port 3000.

| URL | What it shows |
|-----|---------------|
| [http://localhost:3000/docs](http://localhost:3000/docs) | Swagger UI |
| [http://localhost:3000/docs/json](http://localhost:3000/docs/json) and [http://localhost:3000/docs/yaml](http://localhost:3000/docs/yaml) | The original OpenAPI contract |
| [http://localhost:3000/health](http://localhost:3000/health) | Health probe |

The app serves `openapi/openapi.yaml` as-is. Set `PORT` in `.env` to change the port or `DOCS_ENABLED=false` to turn off the documentation, for example in production.

### Implement the API

Implement business logic in `src/handlers/<tag>.handlers.ts`. Running the script again on an existing project refreshes `openapi/openapi.yaml` and `src/generated`; existing handler implementations are not regenerated, although formatting is run. See the generated project's README for the contract-first workflow. The generated `.env` disables authentication for local development; configure OIDC/JWKS authentication for secured operations and do not disable it in production.

Stack: Node 22+ (ESM), Fastify 5, TypeScript 5 (strict), `openapi-typescript` types, Ajv request/response validation from the contract, RFC 9457 problem+json errors, `jose` JWT (OIDC/JWKS) authentication, Helmet, CORS, rate limiting, Pino logging, Zod-validated config, Swagger UI, Vitest, ESLint (flat config) + Prettier, and a multi-stage Dockerfile.

## Repository layout

| Path | Purpose |
|------|---------|
| [`API-Design-System.yaml`](./API-Design-System.yaml) | Organization API design standards |
| [`features/GroundEventReadme.md`](./features/GroundEventReadme.md) | Sample feature requirements |
| [`features/GroundEventOAS.yaml`](./features/GroundEventOAS.yaml) | Sample OAS contract created from those requirements |
| [`features/BookingSystemOAS.yaml`](./features/BookingSystemOAS.yaml) | Booking API contract used in the examples |
| [`features/TemplateOAS.yaml`](./features/TemplateOAS.yaml) | Starting template for a new contract |
| [`generate-webapi.sh`](./generate-webapi.sh) | Generates code from an OAS file into `APIs/` |
| [`run-webapi.sh`](./run-webapi.sh) | Runs a generated .NET API with hot reload |
| [`generate-node-api.sh`](./generate-node-api.sh) | Generates a Node.js / TypeScript (Fastify) API from an OAS file into `APIs/` |
| [`run-node-api.sh`](./run-node-api.sh) | Runs a generated Node.js API with hot reload |
| [`templates/node-fastify/`](./templates/node-fastify) | Project template and contract-first generator used by `generate-node-api.sh` |
| [`templates/aspnetcore/`](./templates/aspnetcore/controller.mustache) | Custom generator templates: concrete controllers returning OAS sample DTOs as C# objects, with Asp.Versioning wiring |
| [`.github/skills/api-oas/`](./.github/skills/api-oas/SKILL.md) | Copilot skill for writing and editing OAS files |
| [`.github/agents/api-webapi-generator.agent.md`](./.github/agents/api-webapi-generator.agent.md) | Copilot agent that builds an API end to end from a prompt |
| `APIs/` | Generated .NET and Node.js API projects |

## Quick reference: generate from the template

[`features/TemplateOAS.yaml`](./features/TemplateOAS.yaml) is a sample contract; copy and adapt it for a real API. Run these commands from the repository root:

**.NET**

```bash
./generate-webapi.sh features/TemplateOAS.yaml
./run-webapi.sh Template
```

**Node.js**

```bash
./generate-node-api.sh features/TemplateOAS.yaml
./run-node-api.sh Template
```

| Swagger UI | URL |
|---|---|
| .NET | [http://localhost:5000/openapi](http://localhost:5000/openapi) |
| Node.js | [http://localhost:3000/docs](http://localhost:3000/docs) |

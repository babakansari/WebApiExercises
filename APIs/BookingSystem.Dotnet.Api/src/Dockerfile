#See https://aka.ms/containerfastmode to understand how Visual Studio uses this Dockerfile to build your images for faster debugging.

# Container we use for final publish
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS base
WORKDIR /app
EXPOSE 80
EXPOSE 443

# Build container
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build

# Copy the code into the container
WORKDIR /src
COPY ["src/BookingSystem.Dotnet.Api.csproj", "BookingSystem.Dotnet.Api/"]

# NuGet restore
RUN dotnet restore "BookingSystem.Dotnet.Api/BookingSystem.Dotnet.Api.csproj"
COPY ["src", "BookingSystem.Dotnet.Api/"]

# Build the API
WORKDIR "BookingSystem.Dotnet.Api"
RUN dotnet build "BookingSystem.Dotnet.Api.csproj" -c Release -o /app/build

# Publish it
FROM build AS publish
RUN dotnet publish "BookingSystem.Dotnet.Api.csproj" -c Release -o /app/publish

# Make the final image for publishing
FROM base AS final
WORKDIR /app
COPY --from=publish /app/publish .
ENTRYPOINT ["dotnet", "BookingSystem.Dotnet.Api.dll"]

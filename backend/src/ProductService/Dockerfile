# ---- Build stage: full .NET SDK compiles and publishes the app ----
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
# Restore first (cached layer as long as the project file does not change)
COPY ProductService.csproj .
RUN dotnet restore ProductService.csproj
COPY . .
RUN dotnet publish ProductService.csproj -c Release -o /app/publish --no-restore /p:UseAppHost=false

# ---- Runtime stage: small ASP.NET Core runtime image, no SDK ----
FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
# Run as the image's built-in non-root user
USER $APP_UID
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3   CMD wget -qO- http://localhost:8080/health || exit 1
ENTRYPOINT ["dotnet", "ProductService.dll"]

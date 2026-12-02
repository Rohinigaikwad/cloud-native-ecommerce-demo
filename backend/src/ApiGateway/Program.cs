var builder = WebApplication.CreateBuilder(args);

// YARP reverse proxy: routes and backend addresses come from the "ReverseProxy"
// configuration section, so Docker Compose / Kubernetes can override the backend
// URLs with environment variables (e.g. ReverseProxy__Clusters__products__Destinations__primary__Address).
builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"));

// CORS: the browser calls the gateway from the Angular apps' origins (a different port),
// so the gateway must explicitly allow those origins.
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options =>
    options.AddDefaultPolicy(policy => policy
        .WithOrigins(allowedOrigins)
        .AllowAnyHeader()
        .AllowAnyMethod()
        .WithExposedHeaders("X-Served-By")));

builder.Services.AddHealthChecks();

var app = builder.Build();

app.UseCors();

app.MapGet("/", () => Results.Ok(new
{
    service = "ApiGateway",
    status = "running",
    routes = new[] { "/api/products/** -> ProductService", "/api/orders/** -> OrderService" }
}));

app.MapHealthChecks("/health");

app.MapReverseProxy();

app.Run();

public partial class Program;

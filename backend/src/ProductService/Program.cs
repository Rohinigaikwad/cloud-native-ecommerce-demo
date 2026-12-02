using ProductService.Data;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();
builder.Services.AddSingleton<IProductRepository, InMemoryProductRepository>();

var app = builder.Build();

app.MapOpenApi();

// Tag every response with the instance name. In Kubernetes this is the pod name,
// which makes load-balancing across replicas visible.
app.Use(async (context, next) =>
{
    context.Response.Headers["X-Served-By"] = $"product-service/{Environment.MachineName}";
    await next();
});

app.MapGet("/", () => Results.Ok(new { service = "ProductService", status = "running" }));

var products = app.MapGroup("/api/products").WithTags("Products");

products.MapGet("/", (IProductRepository repo) => Results.Ok(repo.GetAll()))
    .WithName("GetProducts");

products.MapGet("/{id:int}", (int id, IProductRepository repo) =>
        repo.GetById(id) is { } product ? Results.Ok(product) : Results.NotFound(new { message = $"Product {id} not found" }))
    .WithName("GetProductById");

app.MapHealthChecks("/health");

app.Run();

// Exposed so integration tests can use WebApplicationFactory<Program>.
public partial class Program;

using OrderService.Models;
using OrderService.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();
builder.Services.AddSingleton<OrderStore>();

var productServiceUrl = builder.Configuration["Services:ProductServiceUrl"]
    ?? throw new InvalidOperationException("Configuration 'Services:ProductServiceUrl' is required.");
builder.Services.AddHttpClient<IProductCatalogClient, ProductCatalogClient>(client =>
{
    client.BaseAddress = new Uri(productServiceUrl);
    client.Timeout = TimeSpan.FromSeconds(5);
});

var app = builder.Build();

app.MapOpenApi();

// Tag every response with the instance name (the pod name in Kubernetes).
app.Use(async (context, next) =>
{
    context.Response.Headers["X-Served-By"] = $"order-service/{Environment.MachineName}";
    await next();
});

app.MapGet("/", () => Results.Ok(new { service = "OrderService", status = "running" }));

var orders = app.MapGroup("/api/orders").WithTags("Orders");

orders.MapGet("/", (OrderStore store) => Results.Ok(store.GetAll())).WithName("GetOrders");

orders.MapGet("/{id}", (string id, OrderStore store) =>
        store.Get(id) is { } order ? Results.Ok(order) : Results.NotFound(new { message = $"Order {id} not found" }))
    .WithName("GetOrderById");

orders.MapPost("/", async (CreateOrderRequest request, IProductCatalogClient catalog, OrderStore store,
        ILogger<Program> logger, CancellationToken ct) =>
    {
        if (request.Quantity is < 1 or > 10)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["quantity"] = ["Quantity must be between 1 and 10."]
            });
        }

        if (string.IsNullOrWhiteSpace(request.CustomerName))
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["customerName"] = ["Customer name is required."]
            });
        }

        ProductInfo? product;
        try
        {
            // Ask the Product service for the authoritative name and price.
            product = await catalog.GetProductAsync(request.ProductId, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            logger.LogError(ex, "Product service is unavailable");
            return Results.Problem("Product service is unavailable. Please try again later.", statusCode: 503);
        }

        if (product is null)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["productId"] = [$"Product {request.ProductId} does not exist."]
            });
        }

        var order = new Order(
            store.NextId(),
            product.Id,
            product.Name,
            product.Price,
            request.Quantity,
            product.Price * request.Quantity,
            request.CustomerName.Trim(),
            "Confirmed",
            DateTimeOffset.UtcNow);

        store.Add(order);
        logger.LogInformation("Created order {OrderId} for product {ProductId} x{Quantity}",
            order.Id, order.ProductId, order.Quantity);

        return Results.Created($"/api/orders/{order.Id}", order);
    })
    .WithName("CreateOrder");

app.MapHealthChecks("/health");

app.Run();

// Exposed so integration tests can use WebApplicationFactory<Program>.
public partial class Program;

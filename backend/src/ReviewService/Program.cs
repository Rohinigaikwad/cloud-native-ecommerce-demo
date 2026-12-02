using ReviewService.Models;
using ReviewService.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();
builder.Services.AddSingleton<ReviewStore>();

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
    context.Response.Headers["X-Served-By"] = $"review-service/{Environment.MachineName}";
    await next();
});

app.MapGet("/", () => Results.Ok(new { service = "ReviewService", status = "running" }));

var reviews = app.MapGroup("/api/reviews").WithTags("Reviews");

reviews.MapGet("/product/{productId:int}", (int productId, ReviewStore store) => Results.Ok(store.ForProduct(productId)))
    .WithName("GetProductReviews");

reviews.MapGet("/{id}", (string id, ReviewStore store) =>
        store.Get(id) is { } review ? Results.Ok(review) : Results.NotFound(new { message = $"Review {id} not found" }))
    .WithName("GetReviewById");

reviews.MapPost("/", async (CreateReviewRequest request, IProductCatalogClient catalog, ReviewStore store,
        ILogger<Program> logger, CancellationToken ct) =>
    {
        var errors = new Dictionary<string, string[]>();
        if (request.Rating is < 1 or > 5)
        {
            errors["rating"] = ["Rating must be between 1 and 5."];
        }
        if (string.IsNullOrWhiteSpace(request.Author))
        {
            errors["author"] = ["Author is required."];
        }
        if (request.Comment?.Length > 500)
        {
            errors["comment"] = ["Comment must be 500 characters or fewer."];
        }
        if (errors.Count > 0)
        {
            return Results.ValidationProblem(errors);
        }

        bool exists;
        try
        {
            // Only products the Product service knows can be reviewed.
            exists = await catalog.ProductExistsAsync(request.ProductId, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            logger.LogError(ex, "Product service is unavailable");
            return Results.Problem("Product service is unavailable. Please try again later.", statusCode: 503);
        }

        if (!exists)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["productId"] = [$"Product {request.ProductId} does not exist."]
            });
        }

        var review = new Review(store.NextId(), request.ProductId, request.Rating, request.Author.Trim(),
            request.Comment?.Trim() ?? string.Empty, DateTimeOffset.UtcNow);
        store.Add(review);
        logger.LogInformation("Created review {ReviewId} for product {ProductId} ({Rating}/5)",
            review.Id, review.ProductId, review.Rating);

        return Results.Created($"/api/reviews/{review.Id}", review);
    })
    .WithName("CreateReview");

app.MapHealthChecks("/health");

app.Run();

// Exposed so integration tests can use WebApplicationFactory<Program>.
public partial class Program;

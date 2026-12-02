using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using ReviewService.Models;
using ReviewService.Services;

namespace ReviewService.Tests;

/// <summary>Stands in for the Product service so the Review service can be tested on its own.</summary>
internal sealed class FakeProductCatalogClient : IProductCatalogClient
{
    public bool Unavailable { get; set; }

    public Task<bool> ProductExistsAsync(int productId, CancellationToken ct = default) =>
        Unavailable
            ? throw new HttpRequestException("Product service down")
            : Task.FromResult(productId is >= 1 and <= 6);
}

public class ReviewApiTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly FakeProductCatalogClient _catalog = new();
    private readonly HttpClient _client;

    public ReviewApiTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services =>
                services.AddSingleton<IProductCatalogClient>(_catalog))).CreateClient();
    }

    [Fact]
    public async Task GetProductReviews_SeededProduct_ReturnsAverageAndReviews()
    {
        var summary = await _client.GetFromJsonAsync<ProductReviews>("/api/reviews/product/3");

        Assert.NotNull(summary);
        Assert.Equal(3, summary.ProductId);
        Assert.Equal(3, summary.Count);
        Assert.Equal(4.7, summary.AverageRating);
        Assert.All(summary.Reviews, r => Assert.Equal(3, r.ProductId));
    }

    [Fact]
    public async Task GetProductReviews_ProductWithoutReviews_ReturnsEmptySummary()
    {
        var summary = await _client.GetFromJsonAsync<ProductReviews>("/api/reviews/product/6");

        Assert.NotNull(summary);
        Assert.Equal(0, summary.Count);
        Assert.Equal(0, summary.AverageRating);
        Assert.Empty(summary.Reviews);
    }

    [Fact]
    public async Task CreateReview_Valid_Returns201AndCanBeReadBack()
    {
        var response = await _client.PostAsJsonAsync("/api/reviews", new CreateReviewRequest(2, 4, "Test User", "Nice keys"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var review = await response.Content.ReadFromJsonAsync<Review>();
        Assert.NotNull(review);
        Assert.StartsWith("REV-", review.Id);
        Assert.Equal(4, review.Rating);
        Assert.Equal("Test User", review.Author);

        var fetched = await _client.GetFromJsonAsync<Review>($"/api/reviews/{review.Id}");
        Assert.Equal(review.Id, fetched!.Id);
    }

    [Fact]
    public async Task GetReviewById_Unknown_Returns404()
    {
        var response = await _client.GetAsync("/api/reviews/REV-999999");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public async Task CreateReview_RatingOutOfRange_Returns400(int rating)
    {
        var response = await _client.PostAsJsonAsync("/api/reviews", new CreateReviewRequest(1, rating, "Test", null));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task CreateReview_MissingAuthor_Returns400()
    {
        var response = await _client.PostAsJsonAsync("/api/reviews", new CreateReviewRequest(1, 5, " ", null));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task CreateReview_CommentTooLong_Returns400()
    {
        var response = await _client.PostAsJsonAsync("/api/reviews", new CreateReviewRequest(1, 5, "Test", new string('x', 501)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task CreateReview_UnknownProduct_Returns400()
    {
        var response = await _client.PostAsJsonAsync("/api/reviews", new CreateReviewRequest(999, 5, "Test", null));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task CreateReview_ProductServiceDown_Returns503()
    {
        _catalog.Unavailable = true;

        var response = await _client.PostAsJsonAsync("/api/reviews", new CreateReviewRequest(1, 5, "Test", null));

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
    }

    [Fact]
    public async Task Health_ReturnsHealthy()
    {
        var response = await _client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync());
    }
}

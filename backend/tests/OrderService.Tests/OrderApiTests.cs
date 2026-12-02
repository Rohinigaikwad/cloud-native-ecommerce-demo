using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using OrderService.Models;
using OrderService.Services;

namespace OrderService.Tests;

/// <summary>Stands in for the Product service so the Order service can be tested on its own.</summary>
internal sealed class FakeProductCatalogClient : IProductCatalogClient
{
    public bool Unavailable { get; set; }

    public Task<ProductInfo?> GetProductAsync(int productId, CancellationToken ct = default)
    {
        if (Unavailable)
        {
            throw new HttpRequestException("Product service down");
        }

        return Task.FromResult(productId == 1 ? new ProductInfo(1, "Wireless Headphones", 129.99m, 25) : null);
    }
}

public class OrderApiTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly FakeProductCatalogClient _catalog = new();
    private readonly HttpClient _client;

    public OrderApiTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services =>
                services.AddSingleton<IProductCatalogClient>(_catalog))).CreateClient();
    }

    [Fact]
    public async Task CreateOrder_ValidProduct_ReturnsConfirmedOrderWithTotal()
    {
        var response = await _client.PostAsJsonAsync("/api/orders", new CreateOrderRequest(1, 2, "Demo User"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var order = await response.Content.ReadFromJsonAsync<Order>();
        Assert.NotNull(order);
        Assert.StartsWith("ORD-", order.Id);
        Assert.Equal("Confirmed", order.Status);
        Assert.Equal(259.98m, order.Total);
        Assert.Equal("Wireless Headphones", order.ProductName);
    }

    [Fact]
    public async Task CreatedOrder_CanBeRetrievedById()
    {
        var created = await (await _client.PostAsJsonAsync("/api/orders", new CreateOrderRequest(1, 1, "Test")))
            .Content.ReadFromJsonAsync<Order>();

        var fetched = await _client.GetFromJsonAsync<Order>($"/api/orders/{created!.Id}");

        Assert.Equal(created.Id, fetched!.Id);
    }

    [Fact]
    public async Task CreateOrder_UnknownProduct_Returns400()
    {
        var response = await _client.PostAsJsonAsync("/api/orders", new CreateOrderRequest(999, 1, "Test"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(11)]
    public async Task CreateOrder_InvalidQuantity_Returns400(int quantity)
    {
        var response = await _client.PostAsJsonAsync("/api/orders", new CreateOrderRequest(1, quantity, "Test"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task CreateOrder_ProductServiceDown_Returns503()
    {
        _catalog.Unavailable = true;

        var response = await _client.PostAsJsonAsync("/api/orders", new CreateOrderRequest(1, 1, "Test"));

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
    }

    [Fact]
    public async Task Health_ReturnsHealthy()
    {
        var response = await _client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}

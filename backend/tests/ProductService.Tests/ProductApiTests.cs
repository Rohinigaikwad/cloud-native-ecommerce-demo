using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using ProductService.Models;

namespace ProductService.Tests;

public class ProductApiTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task GetProducts_ReturnsSampleCatalog()
    {
        var products = await _client.GetFromJsonAsync<List<Product>>("/api/products");

        Assert.NotNull(products);
        Assert.Equal(6, products.Count);
        Assert.All(products, p => Assert.True(p.Price > 0));
    }

    [Fact]
    public async Task GetProductById_ReturnsProduct()
    {
        var product = await _client.GetFromJsonAsync<Product>("/api/products/1");

        Assert.NotNull(product);
        Assert.Equal("Wireless Headphones", product.Name);
    }

    [Fact]
    public async Task GetProductById_UnknownId_Returns404()
    {
        var response = await _client.GetAsync("/api/products/999");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Health_ReturnsHealthy()
    {
        var response = await _client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync());
    }
}

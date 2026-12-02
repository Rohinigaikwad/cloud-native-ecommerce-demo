using System.Net;
using OrderService.Models;

namespace OrderService.Services;

public interface IProductCatalogClient
{
    /// <summary>Returns the product, or null when the Product service says it does not exist.</summary>
    Task<ProductInfo?> GetProductAsync(int productId, CancellationToken ct = default);
}

/// <summary>
/// Calls the Product microservice over HTTP (service-to-service communication).
/// The base URL comes from configuration (Services:ProductServiceUrl), so the same
/// image works locally, in Docker Compose and in Kubernetes.
/// </summary>
public class ProductCatalogClient(HttpClient http) : IProductCatalogClient
{
    public async Task<ProductInfo?> GetProductAsync(int productId, CancellationToken ct = default)
    {
        var response = await http.GetAsync($"/api/products/{productId}", ct);
        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }

        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<ProductInfo>(ct);
    }
}

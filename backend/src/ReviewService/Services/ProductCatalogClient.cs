using System.Net;

namespace ReviewService.Services;

public interface IProductCatalogClient
{
    /// <summary>True when the Product service knows the product, false when it answers 404.</summary>
    Task<bool> ProductExistsAsync(int productId, CancellationToken ct = default);
}

/// <summary>
/// Calls the Product microservice over HTTP to check that a reviewed product exists.
/// The base URL comes from configuration (Services:ProductServiceUrl).
/// </summary>
public class ProductCatalogClient(HttpClient http) : IProductCatalogClient
{
    public async Task<bool> ProductExistsAsync(int productId, CancellationToken ct = default)
    {
        var response = await http.GetAsync($"/api/products/{productId}", ct);
        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            return false;
        }

        response.EnsureSuccessStatusCode();
        return true;
    }
}

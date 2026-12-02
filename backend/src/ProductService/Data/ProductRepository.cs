using ProductService.Models;

namespace ProductService.Data;

public interface IProductRepository
{
    IReadOnlyList<Product> GetAll();
    Product? GetById(int id);
}

/// <summary>
/// In-memory product catalog. A real system would use a database; for this demo
/// we keep sample data in memory so the service is self-contained.
/// </summary>
public class InMemoryProductRepository : IProductRepository
{
    private static readonly IReadOnlyList<Product> Products =
    [
        new(1, "Wireless Headphones", "Noise-cancelling over-ear headphones with 30h battery.", "Audio", 129.99m, 25, "🎧"),
        new(2, "Mechanical Keyboard", "Compact 75% keyboard with hot-swappable switches.", "Accessories", 89.50m, 40, "⌨️"),
        new(3, "4K Monitor", "27-inch IPS 4K monitor with USB-C power delivery.", "Displays", 349.00m, 12, "🖥️"),
        new(4, "Ergonomic Mouse", "Vertical wireless mouse that reduces wrist strain.", "Accessories", 49.99m, 60, "🖱️"),
        new(5, "Smart Watch", "Fitness tracking, heart-rate monitor and GPS.", "Wearables", 199.00m, 18, "⌚"),
        new(6, "Portable SSD 1TB", "USB 3.2 portable SSD with 1050 MB/s read speed.", "Storage", 109.00m, 33, "💾")
    ];

    public IReadOnlyList<Product> GetAll() => Products;

    public Product? GetById(int id) => Products.FirstOrDefault(p => p.Id == id);
}

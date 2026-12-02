namespace ProductService.Models;

public record Product(
    int Id,
    string Name,
    string Description,
    string Category,
    decimal Price,
    int Stock,
    string Emoji);

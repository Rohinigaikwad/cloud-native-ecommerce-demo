namespace OrderService.Models;

public record CreateOrderRequest(int ProductId, int Quantity, string CustomerName);

public record Order(
    string Id,
    int ProductId,
    string ProductName,
    decimal UnitPrice,
    int Quantity,
    decimal Total,
    string CustomerName,
    string Status,
    DateTimeOffset CreatedAt);

/// <summary>The subset of the Product service's product that the Order service needs.</summary>
public record ProductInfo(int Id, string Name, decimal Price, int Stock);

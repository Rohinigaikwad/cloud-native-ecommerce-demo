using System.Collections.Concurrent;
using OrderService.Models;

namespace OrderService.Services;

/// <summary>In-memory order storage (no database needed for the demo).</summary>
public class OrderStore
{
    private readonly ConcurrentDictionary<string, Order> _orders = new();
    private int _sequence = 1000;

    public string NextId() => $"ORD-{Interlocked.Increment(ref _sequence)}";

    public void Add(Order order) => _orders[order.Id] = order;

    public Order? Get(string id) => _orders.GetValueOrDefault(id);

    public IReadOnlyList<Order> GetAll() => _orders.Values.OrderByDescending(o => o.CreatedAt).ToList();
}

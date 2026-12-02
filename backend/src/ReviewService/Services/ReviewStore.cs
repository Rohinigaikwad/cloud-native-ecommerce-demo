using System.Collections.Concurrent;
using ReviewService.Models;

namespace ReviewService.Services;

/// <summary>
/// In-memory review storage (no database in this demo), seeded with a few reviews.
/// Because the data lives in memory, the service runs as a single replica in Kubernetes.
/// </summary>
public class ReviewStore
{
    private readonly ConcurrentDictionary<string, Review> _reviews = new();
    private int _lastId = 1000;

    public ReviewStore()
    {
        Seed(1, 5, "Asha", "Great sound and the battery lasts all week.");
        Seed(1, 4, "Marco", "Comfortable, noise cancelling could be stronger.");
        Seed(3, 5, "Lena", "Sharp picture, perfect for coding.");
        Seed(3, 4, "Dev", "Excellent panel, the stand wobbles a little.");
        Seed(3, 5, "Priya", "Colours are fantastic.");
        Seed(5, 4, "Tom", "Good fitness tracking.");
    }

    public string NextId() => $"REV-{Interlocked.Increment(ref _lastId)}";

    public void Add(Review review) => _reviews[review.Id] = review;

    public Review? Get(string id) => _reviews.GetValueOrDefault(id);

    public ProductReviews ForProduct(int productId)
    {
        var reviews = _reviews.Values.Where(r => r.ProductId == productId).OrderByDescending(r => r.CreatedAt).ToList();
        var average = reviews.Count == 0 ? 0 : Math.Round(reviews.Average(r => r.Rating), 1);
        return new ProductReviews(productId, average, reviews.Count, reviews);
    }

    private void Seed(int productId, int rating, string author, string comment) =>
        Add(new Review(NextId(), productId, rating, author, comment, DateTimeOffset.UtcNow));
}

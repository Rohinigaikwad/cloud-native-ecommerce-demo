namespace ReviewService.Models;

public record Review(string Id, int ProductId, int Rating, string Author, string Comment, DateTimeOffset CreatedAt);

public record CreateReviewRequest(int ProductId, int Rating, string Author, string? Comment);

/// <summary>What the product page needs: the average rating, the count and the reviews themselves.</summary>
public record ProductReviews(int ProductId, double AverageRating, int Count, IReadOnlyList<Review> Reviews);

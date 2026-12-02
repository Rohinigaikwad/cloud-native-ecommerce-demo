export interface Product {
  id: number;
  name: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  emoji: string;
}

export interface Review {
  id: string;
  productId: number;
  rating: number;
  author: string;
  comment: string;
  createdAt: string;
}

/** Response of the Review service: GET /api/reviews/product/{productId}. */
export interface ProductReviews {
  productId: number;
  averageRating: number;
  count: number;
  reviews: Review[];
}

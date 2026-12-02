import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, inject, input, numberAttribute, signal, effect } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductApi } from './product-api';
import { Product, ProductReviews } from './product.model';

@Component({
  selector: 'mfe-product-detail',
  imports: [CurrencyPipe, DecimalPipe, RouterLink],
  templateUrl: './product-detail.html',
  styleUrl: './products.css',
})
export class ProductDetail {
  private readonly api = inject(ProductApi);

  /** Bound from the :id route parameter (withComponentInputBinding). */
  readonly id = input.required({ transform: numberAttribute });

  protected readonly product = signal<Product | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly reviews = signal<ProductReviews | null>(null);
  /** True when the Review service could not be reached: the page still works without it. */
  protected readonly reviewsUnavailable = signal(false);

  constructor() {
    effect(() => {
      const id = this.id();
      // Clear the previous product's data, and ignore late responses for an id
      // that is no longer selected (the component is reused across products).
      const current = () => this.id() === id;
      this.product.set(null);
      this.error.set(null);
      this.reviews.set(null);
      this.reviewsUnavailable.set(false);
      this.api.getProduct(id).subscribe({
        next: (p) => current() && this.product.set(p),
        error: () => current() && this.error.set(`Product ${id} could not be loaded.`),
      });
      this.api.getReviews(id).subscribe({
        next: (r) => current() && this.reviews.set(r),
        error: () => current() && this.reviewsUnavailable.set(true),
      });
    });
  }

  protected stars(rating: number): string {
    const full = Math.round(rating);
    return '★'.repeat(full) + '☆'.repeat(5 - full);
  }
}

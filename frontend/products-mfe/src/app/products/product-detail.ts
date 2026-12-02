import { CurrencyPipe } from '@angular/common';
import { Component, inject, input, numberAttribute, signal, effect } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductApi } from './product-api';
import { Product } from './product.model';

@Component({
  selector: 'mfe-product-detail',
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './product-detail.html',
  styleUrl: './products.css',
})
export class ProductDetail {
  private readonly api = inject(ProductApi);

  /** Bound from the :id route parameter (withComponentInputBinding). */
  readonly id = input.required({ transform: numberAttribute });

  protected readonly product = signal<Product | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.id();
      this.api.getProduct(id).subscribe({
        next: (p) => this.product.set(p),
        error: () => this.error.set(`Product ${id} could not be loaded.`),
      });
    });
  }
}

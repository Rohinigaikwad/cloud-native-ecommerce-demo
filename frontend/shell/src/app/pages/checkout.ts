import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, inject, input, numberAttribute, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Product } from '../core/models';
import { ShopApi } from '../core/shop-api';

@Component({
  selector: 'app-checkout',
  imports: [CurrencyPipe, FormsModule, RouterLink],
  template: `
    <section class="panel">
      <a routerLink="/products">&larr; Back to products</a>
      <h2>Checkout</h2>

      @if (loadError()) {
        <p class="error" role="alert">{{ loadError() }}</p>
      } @else if (product(); as p) {
        <p><span style="font-size: 2rem">{{ p.emoji }}</span> <strong>{{ p.name }}</strong> — {{ p.price | currency: 'EUR' }}</p>

        <form (ngSubmit)="placeOrder()">
          <label for="name">Your name</label>
          <input id="name" name="customerName" [ngModel]="customerName()" (ngModelChange)="customerName.set($event)" required />

          <label for="qty">Quantity (1–10)</label>
          <input id="qty" name="quantity" type="number" min="1" max="10" [ngModel]="quantity()" (ngModelChange)="quantity.set($event)" />

          <p>Total: <strong data-testid="total">{{ total() | currency: 'EUR' }}</strong></p>

          @if (orderError()) {
            <p class="error" role="alert">{{ orderError() }}</p>
          }
          <button class="btn" type="submit" [disabled]="submitting() || !customerName().trim()">
            {{ submitting() ? 'Placing order…' : 'Place order' }}
          </button>
        </form>
      } @else {
        <p class="muted">Loading product…</p>
      }
    </section>
  `,
})
export class Checkout {
  private readonly api = inject(ShopApi);
  private readonly router = inject(Router);

  /** Bound from the :id route parameter. */
  readonly id = input.required({ transform: numberAttribute });

  protected readonly product = signal<Product | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly orderError = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly customerName = signal('');
  protected readonly quantity = signal<number>(1);
  protected readonly total = computed(() => (this.product()?.price ?? 0) * (Number(this.quantity()) || 0));

  constructor() {
    effect(() => {
      const id = this.id();
      this.api.getProduct(id).subscribe({
        next: (p) => this.product.set(p),
        error: () => this.loadError.set(`Product ${id} could not be loaded.`),
      });
    });
  }

  protected placeOrder(): void {
    const product = this.product();
    if (!product) return;
    this.submitting.set(true);
    this.orderError.set(null);

    this.api
      .createOrder({ productId: product.id, quantity: Number(this.quantity()), customerName: this.customerName().trim() })
      .subscribe({
        next: (order) => this.router.navigate(['/confirmation', order.id]),
        error: (err) => {
          // ASP.NET Core validation problems carry an "errors" dictionary.
          const errors = err?.error?.errors as Record<string, string[]> | undefined;
          this.orderError.set(errors ? Object.values(errors).flat().join(' ') : 'Order could not be created.');
          this.submitting.set(false);
        },
      });
  }
}

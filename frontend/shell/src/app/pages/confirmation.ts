import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Order } from '../core/models';
import { ShopApi } from '../core/shop-api';

@Component({
  selector: 'app-confirmation',
  imports: [CurrencyPipe, DatePipe, RouterLink],
  template: `
    <section class="panel">
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      } @else if (order(); as o) {
        <h2 class="success">✅ Order confirmed</h2>
        <p>Thank you, <strong>{{ o.customerName }}</strong>! Your order has been placed.</p>
        <table>
          <tr><th>Order number</th><td data-testid="order-id">{{ o.id }}</td></tr>
          <tr><th>Product</th><td>{{ o.productName }}</td></tr>
          <tr><th>Quantity</th><td>{{ o.quantity }}</td></tr>
          <tr><th>Unit price</th><td>{{ o.unitPrice | currency: 'EUR' }}</td></tr>
          <tr><th>Total</th><td><strong>{{ o.total | currency: 'EUR' }}</strong></td></tr>
          <tr><th>Status</th><td>{{ o.status }}</td></tr>
          <tr><th>Placed at</th><td>{{ o.createdAt | date: 'medium' }}</td></tr>
        </table>
        <p><a class="btn" routerLink="/products">Continue shopping</a> &nbsp; <a routerLink="/orders">View all orders</a></p>
      } @else {
        <p class="muted">Loading order…</p>
      }
    </section>
  `,
})
export class Confirmation {
  private readonly api = inject(ShopApi);

  readonly orderId = input.required<string>();

  protected readonly order = signal<Order | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    // Re-read the order from the Order service to prove it was stored.
    effect(() => {
      const id = this.orderId();
      this.api.getOrder(id).subscribe({
        next: (o) => this.order.set(o),
        error: () => this.error.set(`Order ${id} could not be found.`),
      });
    });
  }
}
